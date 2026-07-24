// dayof.jsx — Day-of orchestration. Confirmations roll in live.
// Exports: DayOfBoard
const DO = window.ELLIE_DATA;

function CountRing({ done, total, size = 78 }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - done / total);
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="5" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeWidth="5"
          strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.4,0,0.2,1)' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#fff', lineHeight: 1 }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 26 }}>{done}</div>
          <div style={{ fontSize: 10, opacity: 0.75, marginTop: -1 }}>of {total}</div>
        </div>
      </div>
    </div>
  );
}

function VendorRow({ v, state, time }) {
  // state: 'pending' | 'texting' | 'done'
  const done = state === 'done';
  return (
    <div style={{ display: 'flex', gap: 12, padding: '13px 14px', borderRadius: 15,
      background: done ? 'var(--paper)' : 'transparent',
      border: '1px solid ' + (done ? 'var(--line)' : 'transparent'),
      opacity: state === 'pending' ? 0.5 : 1, transition: 'opacity 0.3s ease, background 0.3s ease' }}>
      <div style={{ flexShrink: 0, marginTop: 1 }}>
        {done ? (
          <div style={{ width: 26, height: 26, borderRadius: 999, background: 'var(--pine)', display: 'grid', placeItems: 'center',
            animation: 'pop 0.3s cubic-bezier(0.2,0.9,0.3,1.3)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
        ) : state === 'texting' ? (
          <div style={{ width: 26, height: 26, borderRadius: 999, border: '2px solid var(--line)', borderTopColor: 'var(--clay)',
            animation: 'spin 0.8s linear infinite' }} />
        ) : (
          <div style={{ width: 26, height: 26, borderRadius: 999, border: '2px dashed var(--line)' }} />
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 18, color: 'var(--ink)', lineHeight: 1.1, flex: '1 1 auto', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.name}</span>
          {done && <span style={{ fontSize: 11, color: 'var(--pine)', fontWeight: 700, flexShrink: 0 }}>✓ {time}</span>}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 3, letterSpacing: '0.03em', textTransform: 'uppercase', fontWeight: 600 }}>{v.role}</div>
        {done && (
          <div style={{ marginTop: 8, background: 'var(--imsg-gray)', borderRadius: 13, borderBottomLeftRadius: 4,
            padding: '7px 11px', fontSize: 13, color: '#000', display: 'inline-block', maxWidth: '100%',
            fontFamily: '-apple-system, system-ui', animation: 'pop 0.3s cubic-bezier(0.2,0.9,0.3,1.3)' }}>
            {v.reply}
          </div>
        )}
        {state === 'texting' && <div style={{ marginTop: 7, fontSize: 12.5, color: 'var(--clay)', fontStyle: 'italic' }}>Ellie is texting them…</div>}
      </div>
    </div>
  );
}

function DayOfBoard({ onClose }) {
  const vendors = DO.DAYOF_VENDORS;
  const total = vendors.length;
  const [done, setDone] = React.useState(0);
  const timer = React.useRef(null);

  const run = React.useCallback(() => {
    setDone(0);
    clearInterval(timer.current);
    let n = 0;
    timer.current = setInterval(() => {
      n += 1;
      setDone(n);
      if (n >= total) clearInterval(timer.current);
    }, 1000);
  }, [total]);

  React.useEffect(() => {
    const t = setTimeout(run, 600);
    return () => { clearTimeout(t); clearInterval(timer.current); };
  }, [run]);

  const allDone = done >= total;

  return (
    <div className="surface-pad">
      <div className="s-head">
        <div className="eyebrow">Day-of board · live</div>
        <h1>The morning<br /><em>of the 19th</em></h1>
      </div>

      {/* live activity card */}
      <div style={{ marginTop: 18, borderRadius: 20, padding: '18px 18px',
        background: 'linear-gradient(150deg, var(--pine) 0%, #1F352A 100%)',
        display: 'flex', alignItems: 'center', gap: 16, boxShadow: '0 10px 28px rgba(31,53,42,0.3)' }}>
        <CountRing done={done} total={total} />
        <div style={{ flex: 1, color: '#fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ width: 7, height: 7, borderRadius: 999, background: allDone ? '#8FD19E' : '#F0C36B',
              boxShadow: '0 0 0 3px rgba(255,255,255,0.12)', flexShrink: 0 }} />
            <span style={{ fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, opacity: 0.85, whiteSpace: 'nowrap' }}>
              Sat, Sep 19 · 6:{42 + Math.min(done, total)} AM
            </span>
          </div>
          <div style={{ fontFamily: 'var(--display)', fontSize: 24, fontWeight: 600, marginTop: 9, lineHeight: 1.12 }}>
            {allDone ? 'All vendors confirmed' : 'Confirming your vendors…'}
          </div>
          <div style={{ fontSize: 12.5, opacity: 0.82, marginTop: 7, lineHeight: 1.35 }}>
            {allDone ? 'Gates open 11:00. You’re clear to go.' : `${done} of ${total} replied. Ellie is on the rest.`}
          </div>
        </div>
      </div>

      <hr className="hr" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {vendors.map((v, i) => {
          const state = i < done ? 'done' : i === done ? 'texting' : 'pending';
          return <VendorRow key={i} v={v} state={state} time={`6:${43 + i} AM`} />;
        })}
      </div>

      {allDone && (
        <div style={{ marginTop: 22, textAlign: 'center', animation: 'pop 0.4s ease' }}>
          <p style={{ fontFamily: 'var(--display)', fontStyle: 'italic', fontSize: 23, lineHeight: 1.3, color: 'var(--pine)', margin: '0 0 16px' }}>
            “8 of 8 confirmed. Go get married — I’ve got the rest.”
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button onClick={run} style={{ border: '1px solid var(--line)', cursor: 'pointer', background: 'var(--paper)',
              color: 'var(--ink)', borderRadius: 12, padding: '12px 20px', fontFamily: 'var(--sans)', fontSize: 14, fontWeight: 600 }}>↺ Replay</button>
            <button onClick={() => onClose && onClose()} style={{ border: 'none', cursor: 'pointer', background: 'var(--pine)',
              color: '#fff', borderRadius: 12, padding: '12px 22px', fontFamily: 'var(--sans)', fontSize: 14, fontWeight: 600 }}>Back to Ellie →</button>
          </div>
        </div>
      )}
    </div>
  );
}

Object.assign(window, { DayOfBoard });
