// studio.jsx — "Ellie Planning Studio": a modern SaaS intake where every field is a select.
const { useState, useRef, useEffect, useMemo, useCallback } = React;
const SD = window.ELLIE_DATA;

// ── custom Select (popover dropdown) ───────────────────────────
function Chevron({ open }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
      style={{ transition: 'transform 0.2s ease', transform: open ? 'rotate(180deg)' : 'none', flexShrink: 0 }}>
      <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Select({ value, placeholder, options, onChange }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const opts = options.map((o) => (typeof o === 'string' ? { label: o } : o));
  const current = opts.find((o) => o.label === value);

  return (
    <div className="sel" ref={wrapRef}>
      <button type="button" className={`sel-trigger ${open ? 'open' : ''} ${value ? 'filled' : ''}`} onClick={() => setOpen((o) => !o)}>
        <span className="sel-val">{current ? current.label : <span className="sel-ph">{placeholder || 'Select…'}</span>}</span>
        <Chevron open={open} />
      </button>
      {open && (
        <div className="sel-pop">
          {opts.map((o, i) => {
            const active = o.label === value;
            return (
              <button type="button" key={i} className={`sel-opt ${active ? 'active' : ''}`}
                onClick={() => { onChange(o.label); setOpen(false); }}>
                <span className="sel-opt-main">
                  <span className="sel-opt-label">{o.label}</span>
                  {o.hint && <span className="sel-opt-hint">{o.hint}</span>}
                </span>
                {active && (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Field({ label, hint, children, span2 }) {
  return (
    <div className={`field ${span2 ? 'span2' : ''}`}>
      <div className="field-label">{label}{hint && <span className="field-hint">{hint}</span>}</div>
      {children}
    </div>
  );
}

// ── form schema (every field is a select) ──────────────────────
const SECTIONS = [
  {
    id: 'basics', kicker: '01', title: 'The basics', sub: 'The shape of the day.',
    fields: [
      { id: 'event', label: 'What are we planning?', span2: true, options: ['Wedding — ceremony & reception', 'Welcome party only', 'Rehearsal dinner', 'Full weekend — 3 events'] },
      { id: 'month', label: 'Month', options: ['May', 'June', 'July', 'August', 'September', 'October'] },
      { id: 'year', label: 'Year', options: ['2026', '2027', 'Still flexible'] },
      { id: 'day', label: 'Day of week', options: ['Friday', 'Saturday', 'Sunday', 'We’re flexible'] },
      { id: 'guests', label: 'Guest count', options: ['Up to 50', '50–80', '80–110', '110–150', '150+'] },
      { id: 'budget', label: 'All-in budget (CAD)', options: ['$30–40K', '$40–55K', '$55–75K', '$75K+', 'Not sure yet'] },
      { id: 'origin', label: 'Most guests travel from', options: ['Seattle / Pacific NW', 'Vancouver / BC', 'Across Canada', 'International'] },
    ],
  },
  {
    id: 'feel', kicker: '02', title: 'Place & feeling', sub: 'Where it happens and how it feels.',
    fields: [
      { id: 'destination', label: 'Destination', span2: true, options: SD.DESTINATIONS.map((d) => ({ label: d.name + ', ' + (d.id === 'whistler' ? 'BC' : d.id === 'tofino' ? 'BC' : 'MX'), hint: d.region })).concat([{ label: 'Help me decide', hint: 'Ellie will compare options for your budget' }]) },
      { id: 'setting', label: 'Setting', options: ['Outdoor — open air', 'Waterfront', 'Indoor + outdoor', 'Fully indoors'] },
      { id: 'vibe', label: 'Overall vibe', options: ['Relaxed & alpine', 'Black-tie formal', 'Bohemian & wild', 'Classic & timeless'] },
      { id: 'palette', label: 'Light & palette', options: ['Golden hour / warm', 'Crisp & white', 'Moody & deep', 'Soft & pastel'] },
      { id: 'noVenue', label: 'Hard no on venues', options: ['Hotel ballrooms', 'Anything indoors', 'Big-box resorts', 'No dealbreakers'] },
    ],
  },
  {
    id: 'details', kicker: '03', title: 'The details', sub: 'What Ellie sources and negotiates first.',
    fields: [
      { id: 'catering', label: 'Catering style', options: ['Plated — 3 course', 'Family-style', 'Stations', 'Cocktail & canapés'] },
      { id: 'bar', label: 'Bar', options: ['Full open bar', 'Beer, wine & bubbles', 'Signature cocktails', 'Dry / non-alc'] },
      { id: 'lodging', label: 'Where guests stay', options: ['Hotel room block', 'Whole-venue stay', 'Cabins / rentals', 'They sort their own'] },
      { id: 'mustHave', label: 'The one must-have', options: ['Riverside ceremony', 'Sunset timing', 'Live band', 'On-site getting-ready suite'] },
      { id: 'kickoff', label: 'Start sourcing', options: ['Right away', 'Within a week', 'This month', 'Just exploring'] },
    ],
  },
];

const TOTAL_FIELDS = SECTIONS.reduce((n, s) => n + s.fields.length, 0);

const PREFILL = {
  event: 'Wedding — ceremony & reception', month: 'September', year: '2026',
  day: 'Saturday', guests: '80–110', budget: '$40–55K', origin: 'Seattle / Pacific NW',
  destination: 'Whistler, BC',
};

const LABELS = {};
SECTIONS.forEach((s) => s.fields.forEach((f) => { LABELS[f.id] = f.label; }));

// ── live brief / summary rail ──────────────────────────────────
function Ring({ pct, size = 54 }) {
  const r = (size - 7) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--st-line)" strokeWidth="4" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--st-pine)" strokeWidth="4"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.5s cubic-bezier(0.4,0,0.2,1)' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, color: 'var(--st-pine)' }}>
        {Math.round(pct * 100)}%
      </div>
    </div>
  );
}

function BriefRail({ values, count, onSubmit }) {
  const filled = SECTIONS.flatMap((s) => s.fields).filter((f) => values[f.id]);
  return (
    <aside className="brief-rail">
      <div className="brief-card">
        <div className="brief-top">
          <Ring pct={count / TOTAL_FIELDS} />
          <div>
            <div className="brief-title">Your brief</div>
            <div className="brief-sub">{count} of {TOTAL_FIELDS} answered · live</div>
          </div>
        </div>

        <div className="brief-list">
          {filled.length === 0 && <div className="brief-empty">Pick a few options and your brief builds here.</div>}
          {filled.map((f) => (
            <div className="brief-row" key={f.id}>
              <span className="brief-k">{LABELS[f.id]}</span>
              <span className="brief-v">{values[f.id]}</span>
            </div>
          ))}
        </div>

        <button className="brief-cta" onClick={onSubmit} disabled={count < TOTAL_FIELDS}>
          {count < TOTAL_FIELDS ? `Answer ${TOTAL_FIELDS - count} more to send` : 'Hand to Ellie'}
          {count >= TOTAL_FIELDS && <span style={{ fontSize: 17 }}>→</span>}
        </button>
        <div className="brief-foot">
          <span className="dot-live" /> Ellie sources 7 venues the moment you send.
        </div>
      </div>
    </aside>
  );
}

// ── success overlay ────────────────────────────────────────────
function SentOverlay({ values, onClose }) {
  const steps = [
    'Emailing 7 Whistler venues with your dates & headcount',
    'Pulling live availability for ' + (values.month || 'September') + ' ' + (values.year || '2026'),
    'Benchmarking quotes against your ' + (values.budget || 'budget'),
  ];
  return (
    <div className="sent-scrim" onClick={onClose}>
      <div className="sent-card" onClick={(e) => e.stopPropagation()}>
        <div className="sent-badge">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <h3>Brief sent to Ellie</h3>
        <p>She’s on it — here’s what’s happening right now:</p>
        <div className="sent-steps">
          {steps.map((s, i) => (
            <div className="sent-step" key={i} style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
              <span className="sent-spin" /><span>{s}</span>
            </div>
          ))}
        </div>
        <button className="sent-done" onClick={onClose}>Back to brief</button>
      </div>
    </div>
  );
}

// ── app ────────────────────────────────────────────────────────
function Studio() {
  const [values, setValues] = useState(PREFILL);
  const [sent, setSent] = useState(false);
  const set = useCallback((id, v) => setValues((p) => ({ ...p, [id]: v })), []);
  const count = useMemo(() => Object.values(values).filter(Boolean).length, [values]);

  return (
    <div className="st-root">
      {/* top bar */}
      <header className="st-nav">
        <div className="st-brand">
          <span className="st-logo">Ellie<span className="st-dot">.</span></span>
          <span className="st-divider" />
          <span className="st-context">Maya &amp; Daniel · Whistler ’26</span>
        </div>
        <nav className="st-tabs">
          <button className="st-tab active">Brief</button>
          <button className="st-tab">Proposals</button>
          <button className="st-tab">Budget</button>
          <button className="st-tab">Timeline</button>
        </nav>
        <div className="st-avatars">
          <div className="st-av st-av-a">M</div>
          <div className="st-av st-av-b">D</div>
        </div>
      </header>

      <div className="st-body">
        <main className="st-main">
          <div className="st-hero">
            <div className="st-eyebrow">New wedding brief</div>
            <h1 className="st-h1">Tell Ellie about <em>your day.</em></h1>
            <p className="st-lede">Every field’s a quick pick — no typing. The more you choose, the sharper Ellie sources, negotiates and books on your behalf.</p>
          </div>

          {SECTIONS.map((sec) => (
            <section className="st-section" key={sec.id}>
              <div className="st-sec-head">
                <span className="st-sec-kicker">{sec.kicker}</span>
                <div>
                  <h2 className="st-sec-title">{sec.title}</h2>
                  <p className="st-sec-sub">{sec.sub}</p>
                </div>
              </div>
              <div className="st-grid">
                {sec.fields.map((f) => (
                  <Field key={f.id} label={f.label} span2={f.span2}>
                    <Select value={values[f.id]} options={f.options} placeholder="Select…" onChange={(v) => set(f.id, v)} />
                  </Field>
                ))}
              </div>
            </section>
          ))}
          <div style={{ height: 40 }} />
        </main>

        <BriefRail values={values} count={count} onSubmit={() => setSent(true)} />
      </div>

      {sent && <SentOverlay values={values} onClose={() => setSent(false)} />}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Studio />);
