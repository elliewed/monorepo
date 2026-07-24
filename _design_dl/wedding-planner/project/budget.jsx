// budget.jsx — Budget & Destination Estimator. Interactive budget slider.
// Exports: BudgetEstimator
const BD = window.ELLIE_DATA;

function bmoney(n) { return '$' + Math.round(n).toLocaleString('en-US'); }

function DestRow({ d, budget, maxGuests, target }) {
  const guests = Math.floor(budget / d.perGuest);
  const fits = guests >= target;
  const pct = Math.max(8, Math.min(100, (guests / maxGuests) * 100));
  const targetPct = Math.min(100, (target / maxGuests) * 100);

  return (
    <div style={{ background: 'var(--paper)', border: d.recommended ? '1px solid var(--pine)' : '1px solid var(--line)',
      borderRadius: 18, overflow: 'hidden', boxShadow: d.recommended ? '0 4px 18px rgba(47,74,60,0.12)' : '0 2px 10px rgba(40,30,20,0.04)' }}>
      <div style={{ position: 'relative', height: 124, overflow: 'hidden' }}>
        <image-slot id={`dest-${d.id}`} shape="rect" fit="cover" placeholder={`${d.name} — drop a photo`}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}></image-slot>
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none',
          background: 'linear-gradient(180deg, rgba(20,30,24,0.1) 0%, rgba(20,30,24,0) 40%, rgba(20,30,24,0.7) 100%)' }} />
        {d.recommended && (
          <div style={{ position: 'absolute', top: 12, right: 12, pointerEvents: 'none',
            background: 'var(--gold)', color: '#fff', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em',
            textTransform: 'uppercase', padding: '5px 10px', borderRadius: 999 }}>Ellie's pick</div>
        )}
        <div style={{ position: 'absolute', left: 16, bottom: 12, pointerEvents: 'none' }}>
          <div style={{ fontFamily: 'var(--display)', color: '#fff', fontWeight: 600, fontSize: 26, lineHeight: 1 }}>{d.name}</div>
          <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 10.5, marginTop: 4, letterSpacing: '0.05em', textTransform: 'uppercase', fontWeight: 600 }}>{d.region}</div>
        </div>
      </div>

      <div style={{ padding: '15px 16px 17px', display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 30, lineHeight: 1.05, color: 'var(--ink)', whiteSpace: 'nowrap' }}>
              ~{guests} <span style={{ fontSize: 15, fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--ink-soft)' }}>guests</span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 5 }}>at {bmoney(d.perGuest)}/guest all-in</div>
          </div>
          <span style={{ fontSize: 11.5, fontWeight: 700, padding: '5px 10px', borderRadius: 999,
            background: fits ? 'rgba(47,74,60,0.1)' : 'rgba(181,103,63,0.12)',
            color: fits ? 'var(--pine)' : 'var(--clay)' }}>
            {fits ? `Hosts your ${target} +${guests - target}` : `Covers ~${guests} of ${target}`}
          </span>
        </div>

        {/* capacity bar with target marker */}
        <div style={{ position: 'relative', height: 10, background: 'var(--paper-2)', borderRadius: 999, border: '1px solid var(--line)' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, borderRadius: 999,
            background: d.recommended ? 'linear-gradient(90deg, var(--pine), var(--pine-soft))' : 'var(--ink-soft)',
            transition: 'width 0.4s cubic-bezier(0.4,0,0.2,1)' }} />
          <div style={{ position: 'absolute', left: `${targetPct}%`, top: -4, bottom: -4, width: 2, background: 'var(--clay)' }} title="Your 80 guests" />
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5, color: 'var(--ink)' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}><path d="M2 12h13M12 5l8 7-8 7" stroke="var(--clay)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          <span><b style={{ color: 'var(--ink)' }}>{bmoney(d.travelPP)}/guest</b> travel · {d.travelNote}</span>
        </div>

        <div className="ellie-note">
          <div className="en-av">E</div>
          <div>
            <div className="en-name">Ellie's read</div>
            <p>{d.read}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function BudgetEstimator({ onClose }) {
  const [budget, setBudget] = React.useState(BD.COUPLE.budget);
  const target = BD.COUPLE.guests;
  const dests = BD.DESTINATIONS;
  const maxGuests = Math.max(...dests.map((d) => Math.floor(80000 / d.perGuest)));

  return (
    <div className="surface-pad">
      <div className="s-head">
        <div className="eyebrow">What your budget buys</div>
        <h1>One budget,<br /><em>three destinations</em></h1>
        <p>Drag to see what your all-in number hosts in each place — and what your guests would spend to get there.</p>
      </div>

      {/* budget slider */}
      <div style={{ background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 18, padding: '18px 18px 20px', marginTop: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span className="eyebrow">Your all-in budget</span>
          <span style={{ fontSize: 11.5, color: 'var(--ink-soft)' }}>for {target} guests</span>
        </div>
        <div className="money" style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 44, lineHeight: 1.05, color: 'var(--pine)', margin: '16px 0 16px' }}>
          {bmoney(budget)} <span style={{ fontSize: 16, fontFamily: 'var(--sans)', color: 'var(--ink-soft)', fontWeight: 600 }}>CAD</span>
        </div>
        <input className="ebudget-range" type="range" min="30000" max="80000" step="1000"
          value={budget} onChange={(e) => setBudget(Number(e.target.value))} style={{ width: '100%' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink-soft)', marginTop: 6 }}>
          <span>$30K</span><span>$80K</span>
        </div>
      </div>

      <hr className="hr" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {dests.map((d) => <DestRow key={d.id} d={d} budget={budget} maxGuests={maxGuests} target={target} />)}
      </div>

      <div style={{ marginTop: 20, textAlign: 'center', padding: '0 6px' }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>The honest answer</div>
        <p style={{ fontFamily: 'var(--display)', fontStyle: 'italic', fontSize: 22, lineHeight: 1.3, color: 'var(--ink)', margin: 0 }}>
          “Whistler puts the most of your {bmoney(budget)} into the day itself, not into 80 plane tickets.”
        </p>
        <button onClick={() => onClose && onClose()} style={{ marginTop: 18, border: 'none', cursor: 'pointer',
          background: 'var(--pine)', color: '#fff', borderRadius: 12, padding: '13px 22px', fontFamily: 'var(--sans)', fontSize: 15, fontWeight: 600 }}>
          Back to Ellie →
        </button>
      </div>
    </div>
  );
}

Object.assign(window, { BudgetEstimator });
