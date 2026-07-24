// proposals.jsx — the Proposal Board surface. Three layouts: cards | table | swipe.
// Exports: ProposalBoard
const PB = window.ELLIE_DATA;

function money(n) { return '$' + n.toLocaleString('en-US'); }

function FitRing({ value, size = 46, light = false }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - value / 100);
  const stroke = light ? '#fff' : 'var(--gold)';
  const track = light ? 'rgba(255,255,255,0.3)' : 'var(--line)';
  return (
    <div className="fit-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth="3.5" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={stroke} strokeWidth="3.5"
          strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round" />
      </svg>
      <div className="fit-num" style={{ color: light ? '#fff' : 'var(--pine)', fontFamily: 'var(--serif)' }}>{value}</div>
    </div>
  );
}

function VenueHero({ v, height = 188 }) {
  return (
    <div style={{ position: 'relative', height, overflow: 'hidden' }}>
      <image-slot
        id={`venue-${v.id}`}
        shape="rect"
        fit="cover"
        placeholder={v.heroCaption}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      ></image-slot>
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'linear-gradient(180deg, rgba(20,30,24,0.18) 0%, rgba(20,30,24,0) 38%, rgba(20,30,24,0.72) 100%)' }} />
      <div style={{ position: 'absolute', top: 12, right: 12, pointerEvents: 'none' }}>
        <FitRing value={v.fit} light size={48} />
      </div>
      <div style={{ position: 'absolute', top: 14, left: 14, pointerEvents: 'none' }}>
        <span style={{ background: 'rgba(255,255,255,0.92)', color: 'var(--pine)', fontSize: 10.5,
          fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', padding: '4px 9px', borderRadius: 999 }}>
          {v.available ? 'Sep 19 available' : 'Waitlist'}
        </span>
      </div>
      <div style={{ position: 'absolute', left: 16, right: 16, bottom: 13, pointerEvents: 'none' }}>
        <div style={{ fontFamily: 'var(--display)', color: '#fff', fontWeight: 600, fontSize: 27, lineHeight: 1, letterSpacing: '-0.005em' }}>{v.name}</div>
        <div style={{ color: 'rgba(255,255,255,0.86)', fontSize: 11.5, marginTop: 5, letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 600 }}>{v.area}</div>
      </div>
    </div>
  );
}

function PriceRow({ v }) {
  const showNeg = v.negotiated && v.negotiated < v.total;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
      <div>
        <div className="money" style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 32, lineHeight: 1, color: 'var(--ink)' }}>
          {money(showNeg ? v.negotiated : v.total)}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 4, letterSpacing: '0.03em', textTransform: 'uppercase', fontWeight: 600 }}>
          All-in · 80 guests
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: 13, color: 'var(--ink)', fontWeight: 600 }}>{v.capacity} cap</div>
        {showNeg && <div className="money" style={{ fontSize: 12, color: 'var(--clay)', marginTop: 3, textDecoration: 'line-through', opacity: 0.7 }}>{money(v.total)}</div>}
      </div>
    </div>
  );
}

function EllieTake({ text }) {
  return (
    <div className="ellie-note">
      <div className="en-av">E</div>
      <div>
        <div className="en-name">Ellie's take</div>
        <p>{text}</p>
      </div>
    </div>
  );
}

function LineItems({ items, total }) {
  return (
    <div>
      <div className="eyebrow" style={{ marginBottom: 10 }}>What's included</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        {items.map((li, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 14, fontSize: 13.5, lineHeight: 1.3 }}>
            <span style={{ color: 'var(--ink)', flex: 1, minWidth: 0 }}>{li.label}</span>
            <span className="money" style={{ color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{money(li.amount)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChooseButton({ v, selected, onChoose }) {
  return (
    <button
      onClick={() => onChoose(v)}
      style={{
        width: '100%', border: 'none', cursor: 'pointer', borderRadius: 13,
        padding: '14px 16px', fontFamily: 'var(--sans)', fontSize: 15, fontWeight: 600,
        background: selected ? 'var(--gold)' : 'var(--pine)', color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        transition: 'background 0.2s ease, transform 0.12s ease',
      }}
      onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.985)'}
      onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
    >
      {selected
        ? <>✓ Sent to Ellie — she'll negotiate</>
        : <>Lock in {v.name} <span style={{ fontSize: 17 }}>→</span></>}
    </button>
  );
}

function VenueCard({ v, selected, onChoose }) {
  return (
    <div style={{ background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 20, overflow: 'hidden',
      boxShadow: selected ? '0 0 0 2px var(--gold)' : '0 2px 14px rgba(40,30,20,0.05)' }}>
      <VenueHero v={v} />
      <div style={{ padding: '16px 16px 18px', display: 'flex', flexDirection: 'column', gap: 15 }}>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--ink)' }}>{v.blurb}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {v.tags.map((t, i) => <span key={i} className="pill-tag pine">{t}</span>)}
        </div>
        <PriceRow v={v} />
        <div style={{ height: 1, background: 'var(--line)' }} />
        <LineItems items={v.lineItems} total={v.total} />
        <EllieTake text={v.ellieTake} />
        <ChooseButton v={v} selected={selected} onChoose={onChoose} />
      </div>
    </div>
  );
}

function RuledOut({ data }) {
  return (
    <div style={{ marginTop: 18, border: '1px dashed var(--line)', borderRadius: 16, padding: '14px 16px',
      background: 'transparent', opacity: 0.85 }}>
      <div className="eyebrow" style={{ color: 'var(--ink-soft)' }}>Ruled out by Ellie</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 7, gap: 10 }}>
        <div style={{ fontFamily: 'var(--display)', fontSize: 21, fontWeight: 600, color: 'var(--ink-soft)' }}>{data.name}</div>
        <div className="money" style={{ fontSize: 13, color: 'var(--clay)', flexShrink: 0 }}>{money(data.total)}</div>
      </div>
      <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.5, color: 'var(--ink-soft)' }}>{data.reason}</p>
    </div>
  );
}

// ── Table / comparison layout ───────────────────────────────
function CompareTable({ venues, selected, onChoose }) {
  const rows = [
    { label: 'All-in (80)', get: (v) => money(v.negotiated && v.negotiated < v.total ? v.negotiated : v.total), strong: true },
    { label: 'Capacity', get: (v) => `${v.capacity} guests` },
    { label: 'Sep 19', get: (v) => (v.available ? '✓ Available' : 'Waitlist') },
    { label: 'Fit score', get: (v) => `${v.fit} / 100` },
    { label: 'Setting', get: (v) => v.tags[0] },
    { label: 'Catering', get: (v) => v.tags[1] },
    { label: 'Backup', get: (v) => v.tags[2] },
  ];
  return (
    <div style={{ overflowX: 'auto', margin: '0 -18px', padding: '0 18px', scrollbarWidth: 'none' }}>
      <div style={{ display: 'grid', gridTemplateColumns: `84px repeat(${venues.length}, 132px)`, gap: 0, minWidth: 'min-content' }}>
        {/* header */}
        <div style={{ position: 'sticky', left: 0, background: 'var(--paper-2)', zIndex: 2 }} />
        {venues.map((v) => (
          <div key={v.id} style={{ padding: '0 7px 12px', textAlign: 'center',
            borderTop: v.id === 'cheakamus' ? '2px solid var(--gold)' : '2px solid transparent' }}>
            <div style={{ height: 64, borderRadius: 12, overflow: 'hidden', position: 'relative', marginBottom: 8 }}>
              <image-slot id={`venue-${v.id}`} shape="rect" fit="cover" placeholder={v.heroCaption}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}></image-slot>
            </div>
            <div style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 17, lineHeight: 1, color: 'var(--ink)' }}>{v.name}</div>
            {v.id === 'cheakamus' && <div className="eyebrow" style={{ marginTop: 5, fontSize: 9.5 }}>Ellie's pick</div>}
          </div>
        ))}
        {/* rows */}
        {rows.map((r, ri) => (
          <React.Fragment key={ri}>
            <div style={{ position: 'sticky', left: 0, background: 'var(--paper-2)', zIndex: 2,
              fontSize: 11, fontWeight: 600, color: 'var(--ink-soft)', textTransform: 'uppercase', letterSpacing: '0.04em',
              display: 'flex', alignItems: 'center', padding: '11px 8px 11px 0', borderTop: '1px solid var(--line)' }}>{r.label}</div>
            {venues.map((v) => (
              <div key={v.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
                padding: '11px 7px', borderTop: '1px solid var(--line)',
                background: v.id === 'cheakamus' ? 'rgba(176,136,63,0.06)' : 'transparent',
                fontSize: r.strong ? 15 : 13, fontWeight: r.strong ? 700 : 500,
                fontFamily: r.strong ? 'var(--display)' : 'var(--sans)',
                color: r.label === 'Sep 19' && v.available ? 'var(--pine)' : 'var(--ink)' }}>
                {r.get(v)}
              </div>
            ))}
          </React.Fragment>
        ))}
      </div>
      <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {venues.map((v) => (
          <EllieTake key={v.id} text={`${v.name} — ${v.ellieTake}`} />
        ))}
      </div>
      <div style={{ marginTop: 16 }}>
        <ChooseButton v={venues[0]} selected={selected === venues[0].id} onChoose={onChoose} />
      </div>
    </div>
  );
}

// ── Swipe layout ────────────────────────────────────────────
function SwipeBoard({ venues, selected, onChoose }) {
  const [idx, setIdx] = React.useState(0);
  const ref = React.useRef(null);
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== idx) setIdx(i);
  };
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span className="eyebrow">Swipe through · {idx + 1} / {venues.length}</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {venues.map((_, i) => (
            <div key={i} style={{ width: i === idx ? 20 : 7, height: 7, borderRadius: 999,
              background: i === idx ? 'var(--pine)' : 'var(--line)', transition: 'all 0.25s ease' }} />
          ))}
        </div>
      </div>
      <div ref={ref} onScroll={onScroll} style={{ display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory',
        gap: 14, margin: '0 -18px', padding: '0 18px', scrollbarWidth: 'none' }}>
        {venues.map((v) => (
          <div key={v.id} style={{ flex: '0 0 100%', scrollSnapAlign: 'center' }}>
            <VenueCard v={v} selected={selected === v.id} onChoose={onChoose} />
          </div>
        ))}
      </div>
    </div>
  );
}

function ProposalBoard({ layout, onClose }) {
  const venues = PB.PROPOSALS;
  const [selected, setSelected] = React.useState(null);
  const onChoose = (v) => {
    setSelected(v.id);
    setTimeout(() => onClose && onClose(), 1100);
  };

  return (
    <div className="surface-pad">
      <div className="s-head">
        <div className="eyebrow">Your proposal board</div>
        <h1>Three venues,<br /><em>side by side</em></h1>
        <p>Sep 19, 2026 · 80 guests · Whistler. Sorted by how well each fits what you told me — my honest read on every one.</p>
      </div>
      <hr className="hr" />

      {layout === 'cards' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {venues.map((v) => <VenueCard key={v.id} v={v} selected={selected === v.id} onChoose={onChoose} />)}
          <RuledOut data={PB.RULED_OUT} />
        </div>
      )}
      {layout === 'table' && <CompareTable venues={venues} selected={selected} onChoose={onChoose} />}
      {layout === 'swipe' && <SwipeBoard venues={venues} selected={selected} onChoose={onChoose} />}
    </div>
  );
}

Object.assign(window, { ProposalBoard });
