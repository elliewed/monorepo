// plan-app.jsx — Ellie structured intake (Nowadays-style). Every choice is a dropdown.
const { useState, useMemo } = React;

const OPTS = {
  season: ['Spring', 'Summer', 'Fall', 'Winter'],
  year: ['2026', '2027', '2028'],
  flex: [
    { value: 'set', label: 'We have a set date' },
    { value: 'month', label: 'Flexible within a month' },
    { value: 'open', label: 'Fully flexible on dates' },
  ],
  guests: [
    { value: 'u50', label: 'Under 50', hint: 'Intimate' },
    { value: '50-80', label: '50 – 80 guests' },
    { value: '80-120', label: '80 – 120 guests' },
    { value: '120+', label: '120+ guests', hint: 'Large' },
  ],
  budget: [
    { value: 'u30', label: 'Under $30K' },
    { value: '30-45', label: '$30K – $45K' },
    { value: '45-60', label: '$45K – $60K' },
    { value: '60+', label: '$60K +' },
    { value: 'unsure', label: 'Not sure yet', hint: "Ellie will guide you" },
  ],
  destination: [
    { value: 'whistler', label: 'Whistler, BC', hint: '2 hr drive from Vancouver' },
    { value: 'tofino', label: 'Tofino, BC', hint: 'Vancouver Island coast' },
    { value: 'okanagan', label: 'Okanagan', hint: 'Wine country' },
    { value: 'banff', label: 'Banff, AB', hint: 'Rocky Mountains' },
    { value: 'cabo', label: 'Cabo San Lucas', hint: 'Mexico · destination' },
    { value: 'choose', label: 'Help me choose', hint: 'Compare options' },
  ],
  vibe: ['Relaxed', 'Alpine', 'Golden-hour', 'Intimate', 'Lively', 'Classic', 'Modern', 'Rustic', 'Romantic', 'Black-tie'],
  mustHaves: ['Waterfront', 'Outdoor ceremony', 'Mountain views', 'Indoor backup plan', 'On-site lodging', 'All-in-one venue', 'Dog-friendly'],
  dealbreakers: ['No hotel ballrooms', 'No long guest transfers', 'No shared-day venues', 'Must be step-free / accessible', 'Must allow outside catering'],
  splurge: ['Food & drink', 'Photography', 'The venue itself', 'Music & dancing', 'Florals & design'],
  approach: [
    { value: 'protect', label: 'Protect the budget hard' },
    { value: 'flex', label: 'Flexible for the right venue' },
  ],
  stakeholders: [
    { value: 'two', label: 'Just the two of us' },
    { value: 'parents', label: 'Us + our parents', hint: 'Shared workspace' },
    { value: 'planner', label: 'Us + a day-of planner' },
    { value: 'party', label: 'The whole wedding party' },
  ],
  decision: [
    { value: 'approve', label: 'Approve every booking myself' },
    { value: 'auto', label: 'Autopilot the small stuff' },
  ],
  channel: ['iMessage', 'SMS', 'WhatsApp', 'Email'],
};

const DEST_META = {
  whistler: { base: 7, travel: 'Under $300 / guest', label: 'Whistler' },
  tofino: { base: 4, travel: '~$540 / guest', label: 'Tofino' },
  okanagan: { base: 6, travel: '~$320 / guest', label: 'the Okanagan' },
  banff: { base: 5, travel: '~$480 / guest', label: 'Banff' },
  cabo: { base: 6, travel: '~$650 / guest', label: 'Cabo' },
  choose: { base: 0, travel: 'Varies by region', label: 'a few regions' },
};

const BUDGET_LABEL = { u30: 'under $30K', '30-45': '$30–45K', '45-60': '$45–60K', '60+': '$60K+', unsure: 'an open budget' };
const GUEST_LABEL = { u50: 'under 50', '50-80': '50–80', '80-120': '80–120', '120+': '120+' };

function Ring({ pct }) {
  const r = 26, c = 2 * Math.PI * r, off = c * (1 - pct);
  return (
    <div className="brief-ring">
      <svg width="60" height="60" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="30" cy="30" r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="4" />
        <circle cx="30" cy="30" r={r} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={off} style={{ transition: 'stroke-dashoffset .5s cubic-bezier(.4,0,.2,1)' }} />
      </svg>
      <div className="br-num">{Math.round(pct * 100)}<span style={{ fontSize: 11 }}>%</span></div>
    </div>
  );
}

// value-or-placeholder span for the brief sentence
function V({ v, ph }) {
  return v ? <b>{v}</b> : <span className="ph">{ph}</span>;
}

function BriefStat({ icon, label, value }) {
  return (
    <div className="brief-stat">
      <span>{icon}{label}</span>
      <b>{value}</b>
    </div>
  );
}

function App() {
  const [f, setF] = useState({
    partnerA: '', partnerB: '', phone: '',
    season: '', year: '', flex: '', guests: '', budget: '',
    destination: '', vibe: [], mustHaves: [], dealbreakers: [],
    splurge: '', approach: '', stakeholders: '', decision: '', channel: 'iMessage',
  });
  const [submitted, setSubmitted] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  // progress
  const required = ['partnerA', 'partnerB', 'phone', 'season', 'year', 'guests', 'budget', 'destination', 'vibe', 'splurge', 'stakeholders', 'channel'];
  const answered = required.filter((k) => (Array.isArray(f[k]) ? f[k].length > 0 : !!f[k])).length;
  const pct = answered / required.length;
  const core = ['partnerA', 'partnerB', 'phone', 'guests', 'budget', 'destination'];
  const ready = core.every((k) => !!f[k]);

  // derived stats
  const dm = f.destination ? DEST_META[f.destination] : null;
  const venues = useMemo(() => {
    if (!dm || !dm.base) return '—';
    let n = dm.base;
    if (f.budget === '60+') n += 2; else if (f.budget === 'u30') n -= 2;
    if (f.guests === '120+') n -= 2; else if (f.guests === 'u50') n += 1;
    return `≈ ${Math.max(3, n)} in range`;
  }, [dm, f.budget, f.guests]);

  const vibeText = f.vibe.length ? f.vibe.map((v) => v.toLowerCase()).join(', ') : '';

  if (submitted) {
    const params = f.destination === 'whistler' ? '?open=proposals' : '?open=budget';
    return (
      <div>
        <div className="topbar">
          <div className="brand">Ellie<span className="dot">.</span><small>Plan</small></div>
          <div className="topbar-actions">
            <a className="ghost-link" href="Ellie — Wedding AI.html">See the live demo →</a>
          </div>
        </div>
        <div className="confirm-wrap">
          <div className="confirm-badge">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
          <div className="eyebrow">Brief received</div>
          <h1>I'm <em>on it</em>{f.partnerA ? `, ${f.partnerA}` : ''}.</h1>
          <p>
            I'll email {dm ? dm.base || 'the best' : 'the best'} {dm ? dm.label : ''} venues today with your dates and headcount,
            follow up every two days, and text you the moment real proposals land. First batch usually by <strong>Thursday</strong>.
          </p>
          <div className="confirm-card">
            <div className="cc-row"><span>Couple</span><b>{f.partnerA || '—'} &amp; {f.partnerB || '—'}</b></div>
            <div className="cc-row"><span>When</span><b>{[f.season, f.year].filter(Boolean).join(' ') || 'Flexible'}</b></div>
            <div className="cc-row"><span>Headcount &amp; budget</span><b>{f.guests ? GUEST_LABEL[f.guests] : '—'} · {f.budget ? BUDGET_LABEL[f.budget] : '—'}</b></div>
            <div className="cc-row"><span>Destination</span><b>{dm ? dm.label : '—'}</b></div>
            <div className="cc-row"><span>I'll reach you on</span><b>{f.channel} · {f.phone || '—'}</b></div>
          </div>
          <div className="confirm-actions">
            <a className="btn-primary" href={`Ellie — Wedding AI.html${params}`}>Preview your proposal board <span style={{ fontSize: 17 }}>→</span></a>
            <button className="btn-ghost" onClick={() => setSubmitted(false)}>Back to my brief</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="topbar">
        <div className="brand">Ellie<span className="dot">.</span><small>Plan</small></div>
        <div className="topbar-actions">
          <a className="ghost-link" href="Ellie — Wedding AI.html">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg>
            Prefer to text? Talk to Ellie
          </a>
        </div>
      </div>

      <div className="plan-grid">
        {/* form */}
        <div>
          <div className="lede">
            <div className="eyebrow">Your wedding brief · 2 minutes</div>
            <h1>Tell me the shape of it.<br /><em>I'll handle the rest.</em></h1>
            <p>Pick from the options below — no essays. The more you tell me, the sharper the venues I bring back. You can change any of it later over text.</p>
          </div>

          <div className="form-col">
            <section className="section">
              <div className="section-head"><span className="section-num">01</span><h2>Who's getting married</h2></div>
              <div className="field-grid">
                <Field label="Partner one"><TextField value={f.partnerA} onChange={set('partnerA')} placeholder="First name" /></Field>
                <Field label="Partner two"><TextField value={f.partnerB} onChange={set('partnerB')} placeholder="First name" /></Field>
                <Field label="Best mobile number" full><TextField value={f.phone} onChange={set('phone')} placeholder="(604) 000-0000" type="tel" /></Field>
              </div>
            </section>

            <section className="section">
              <div className="section-head"><span className="section-num">02</span><h2>The basics</h2></div>
              <div className="field-grid">
                <Field label="Season"><Select value={f.season} options={OPTS.season} onChange={set('season')} placeholder="Pick a season" /></Field>
                <Field label="Year"><Select value={f.year} options={OPTS.year} onChange={set('year')} placeholder="Pick a year" /></Field>
                <Field label="Date flexibility" full><Select value={f.flex} options={OPTS.flex} onChange={set('flex')} placeholder="How fixed is the date?" /></Field>
                <Field label="Guest count"><Select value={f.guests} options={OPTS.guests} onChange={set('guests')} placeholder="How many?" /></Field>
                <Field label="All-in budget"><Select value={f.budget} options={OPTS.budget} onChange={set('budget')} placeholder="Comfortable range" /></Field>
              </div>
            </section>

            <section className="section">
              <div className="section-head"><span className="section-num">03</span><h2>Place &amp; feeling</h2></div>
              <div className="field-grid">
                <Field label="Destination" full><Select value={f.destination} options={OPTS.destination} onChange={set('destination')} placeholder="Where are you dreaming of?" /></Field>
                <Field label="The vibe" full><MultiSelect value={f.vibe} options={OPTS.vibe} max={3} onChange={set('vibe')} placeholder="Pick up to 3 words" /></Field>
                <Field label="Must-haves" optional full><MultiSelect value={f.mustHaves} options={OPTS.mustHaves} onChange={set('mustHaves')} placeholder="Anything the venue must have?" /></Field>
              </div>
            </section>

            <section className="section">
              <div className="section-head"><span className="section-num">04</span><h2>Guardrails</h2><span className="section-sub">So I don't waste your time</span></div>
              <div className="field-grid">
                <Field label="Hard no's" optional full><MultiSelect value={f.dealbreakers} options={OPTS.dealbreakers} onChange={set('dealbreakers')} placeholder="Anything that's an instant pass?" /></Field>
                <Field label="Splurge on"><Select value={f.splurge} options={OPTS.splurge} onChange={set('splurge')} placeholder="What matters most?" /></Field>
                <Field label="Budget approach"><Select value={f.approach} options={OPTS.approach} onChange={set('approach')} placeholder="How should I negotiate?" /></Field>
              </div>
            </section>

            <section className="section">
              <div className="section-head"><span className="section-num">05</span><h2>Who &amp; how</h2></div>
              <div className="field-grid">
                <Field label="Who's involved"><Select value={f.stakeholders} options={OPTS.stakeholders} onChange={set('stakeholders')} placeholder="Decision makers" /></Field>
                <Field label="Booking style"><Select value={f.decision} options={OPTS.decision} onChange={set('decision')} placeholder="How much autonomy?" /></Field>
                <Field label="Reach me on" full><Select value={f.channel} options={OPTS.channel} onChange={set('channel')} placeholder="Preferred channel" /></Field>
              </div>
            </section>
          </div>
        </div>

        {/* brief panel */}
        <aside className="brief-col">
          <div className="brief">
            <div className="brief-top">
              <Ring pct={pct} />
              <div>
                <div className="bt-label">Your brief · {answered}/{required.length}</div>
                <div className="bt-title">{ready ? 'Ready when you are' : 'Building your brief'}</div>
              </div>
            </div>
            <div className="brief-body">
              <div className="brief-sentence">
                <V v={f.partnerA} ph="You" /> &amp; <V v={f.partnerB} ph="your partner" /> want a{' '}
                <V v={vibeText} ph="…" /> wedding for <V v={f.guests ? GUEST_LABEL[f.guests] : ''} ph="—" /> guests in{' '}
                <V v={dm ? dm.label : ''} ph="a destination" />, <V v={[f.season, f.year].filter(Boolean).join(' ')} ph="someday" />, on{' '}
                <V v={f.budget ? BUDGET_LABEL[f.budget] : ''} ph="a budget" />.{f.splurge ? <> Splurge goes to <b>{f.splurge.toLowerCase()}</b>.</> : ''}
              </div>
              <div className="brief-stats">
                <BriefStat label="Venues I'd reach" value={venues}
                  icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-5h6v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>} />
                <BriefStat label="Guest travel" value={dm ? dm.travel : '—'}
                  icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M2 16l9-9 4 4-9 9H2v-4zM14 5l3-3 4 4-3 3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>} />
                <BriefStat label="First proposals" value={ready ? 'By Thursday' : '—'}
                  icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.7"/><path d="M3 9h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>} />
                <BriefStat label="I'll reach you on" value={f.channel}
                  icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M21 11.5a8.38 8.38 0 01-9 8.5 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.2a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 018.5-8.5 8.48 8.48 0 018.5 8.5z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/></svg>} />
              </div>
            </div>
            <div className="brief-foot">
              <button className="cta" disabled={!ready} onClick={() => { setSubmitted(true); window.scrollTo(0, 0); }}>
                {ready ? <>Hand it to Ellie <span style={{ fontSize: 17 }}>→</span></> : 'Fill the essentials to start'}
              </button>
              <div className="cta-note">{ready ? 'No payment now. Ellie texts you first.' : `Need name, number, guests, budget & destination`}</div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
