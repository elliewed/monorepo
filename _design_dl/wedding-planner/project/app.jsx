// app.jsx — shell: playback engine, phone scaling, surface sheets, journey nav, tweaks.
const { useState, useEffect, useRef, useCallback, useMemo } = React;
const DATA = window.ELLIE_DATA;

// ── design directions (applied as CSS vars on .stage) ──────────
const PALETTES = {
  'Pine & Clay': { '--canvas': '#E9E2D5', '--canvas-2': '#E2DACB', '--ink': '#23271F', '--ink-soft': '#5A5A4E',
    '--paper': '#FBF8F2', '--paper-2': '#F4EEE3', '--line': '#DED5C5', '--pine': '#2F4A3C', '--pine-soft': '#5E7A6B', '--clay': '#B5673F', '--gold': '#B0883F' },
  'Ink & Gold': { '--canvas': '#ECE7DD', '--canvas-2': '#E4DCCB', '--ink': '#1C1B17', '--ink-soft': '#595447',
    '--paper': '#FBF8F1', '--paper-2': '#F3EEE2', '--line': '#DFD6C4', '--pine': '#2A2722', '--pine-soft': '#6F6553', '--clay': '#9A6A33', '--gold': '#A9843A' },
  'Plum & Sand': { '--canvas': '#ECE4DC', '--canvas-2': '#E5D9CF', '--ink': '#2A2230', '--ink-soft': '#645A66',
    '--paper': '#FBF7F2', '--paper-2': '#F3EBE3', '--line': '#E0D5C8', '--pine': '#5A3A4E', '--pine-soft': '#8A6679', '--clay': '#C0773F', '--gold': '#A9772E' },
};
const TYPEFACES = {
  'Editorial': { '--display': "'Cormorant Garamond', Georgia, serif", '--serif': "'Newsreader', Georgia, serif", '--sans': "'Hanken Grotesk', system-ui, sans-serif" },
  'Modern serif': { '--display': "'Newsreader', Georgia, serif", '--serif': "'Newsreader', Georgia, serif", '--sans': "'Instrument Sans', system-ui, sans-serif" },
  'Literary': { '--display': "'Spectral', Georgia, serif", '--serif': "'Spectral', Georgia, serif", '--sans': "'Instrument Sans', system-ui, sans-serif" },
};

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "palette": "Pine & Clay",
  "typeface": "Editorial",
  "chatTreatment": "contact",
  "proposalLayout": "cards"
}/*EDITMODE-END*/;

// ── playback engine ────────────────────────────────────────────
function usePlayback(thread) {
  const total = thread.length;
  const [revealed, setRevealed] = useState(0);
  const [typing, setTyping] = useState(false);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    if (revealed >= total) { setPlaying(false); return; }
    const next = thread[revealed];
    if (next.from === 'ellie') {
      setTyping(true);
      const dur = Math.max(850, Math.min(2400, 650 + (next.text ? next.text.length * 20 : 400)));
      const t = setTimeout(() => { setTyping(false); setRevealed((c) => c + 1); }, dur);
      return () => clearTimeout(t);
    } else {
      setTyping(false);
      const t = setTimeout(() => setRevealed((c) => c + 1), 780);
      return () => clearTimeout(t);
    }
  }, [revealed, playing, total, thread]);

  const advance = useCallback(() => { setTyping(false); setRevealed((c) => Math.min(total, c + 1)); }, [total]);
  const restart = useCallback(() => { setTyping(false); setRevealed(0); setPlaying(true); }, []);
  const seek = useCallback((i) => { setTyping(false); setRevealed(i); setPlaying(true); }, []);
  const toggle = useCallback(() => setPlaying((p) => { if (p) setTyping(false); return !p; }), []);

  return { revealed, typing, playing, total, advance, restart, seek, toggle, setPlaying };
}

// ── phone scaler ───────────────────────────────────────────────
function usePhoneScale(W, H) {
  const ref = useRef(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const compute = () => {
      const el = ref.current;
      if (!el) return;
      const availW = el.clientWidth - 24;
      const availH = el.clientHeight - 172; // leave room for transport bar + gaps + padding
      setScale(Math.max(0.42, Math.min(1.0, Math.min(availW / W, availH / H))));
    };
    compute();
    window.addEventListener('resize', compute);
    return () => window.removeEventListener('resize', compute);
  }, [W, H]);
  return [ref, scale];
}

// ── surface sheet ──────────────────────────────────────────────
function Sheet({ surface, closing, layout, onClose }) {
  const meta = {
    budget: { url: 'ellie.com/maya-daniel/budget' },
    proposals: { url: 'ellie.com/maya-daniel/proposals' },
    dayof: { url: 'ellie.com/maya-daniel/day-of' },
  }[surface];
  return (
    <div className={`sheet ${closing ? 'closing' : ''}`}>
      <div className="sheet-bar">
        <div className="url">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M7 11V8a5 5 0 0110 0v3" stroke="currentColor" strokeWidth="1.8"/><rect x="4.5" y="11" width="15" height="9" rx="2.5" stroke="currentColor" strokeWidth="1.8"/></svg>
          {meta.url}
        </div>
        <button className="sheet-done" onClick={onClose}>Done</button>
      </div>
      <div className="sheet-scroll">
        {surface === 'budget' && <BudgetEstimator onClose={onClose} />}
        {surface === 'proposals' && <ProposalBoard layout={layout} onClose={onClose} />}
        {surface === 'dayof' && <DayOfBoard onClose={onClose} />}
      </div>
    </div>
  );
}

// ── transport bar ──────────────────────────────────────────────
function Transport({ pb, chapterLabel }) {
  const atEnd = pb.revealed >= pb.total;
  return (
    <div className="transport">
      <button className="t-btn ghost" onClick={pb.restart} title="Restart">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M3 12a9 9 0 109-9 9 9 0 00-7 3.3M3 3.5V8h4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>
      <span className="t-label">{atEnd ? <b>Story complete</b> : <>Now: <b>{chapterLabel}</b></>}</span>
      {atEnd ? (
        <button className="t-btn" onClick={pb.restart} title="Replay">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M3 12a9 9 0 109-9 9 9 0 00-7 3.3M3 3.5V8h4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
      ) : (
        <button className="t-btn" onClick={pb.toggle} title={pb.playing ? 'Pause' : 'Play'}>
          {pb.playing
            ? <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
            : <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg>}
        </button>
      )}
    </div>
  );
}

// ── app ────────────────────────────────────────────────────────
function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const pb = usePlayback(DATA.THREAD);
  const [phoneRef, scale] = usePhoneScale(402, 874);
  const [sheet, setSheet] = useState(null); // { surface, closing }

  const openSurface = useCallback((surface) => { pb.setPlaying(false); setSheet({ surface, closing: false }); }, [pb]);
  const closeSheet = useCallback(() => {
    setSheet((s) => (s ? { ...s, closing: true } : s));
    setTimeout(() => { setSheet(null); pb.setPlaying(true); }, 320);
  }, [pb]);

  const chapters = DATA.CHAPTERS;
  const activeChapter = useMemo(() => {
    let a = chapters[0];
    for (const c of chapters) if (pb.revealed >= c.startIndex) a = c;
    return a;
  }, [pb.revealed, chapters]);

  const onChapter = (ch) => {
    pb.seek(ch.startIndex);
    if (ch.surface) setTimeout(() => openSurface(ch.surface), 260);
    else if (sheet) closeSheet();
  };

  const styleVars = { ...PALETTES[t.palette], ...TYPEFACES[t.typeface] };

  // deep-link: ?open=proposals|budget|dayof reveals the thread and opens a surface
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('open');
    if (p && ['budget', 'proposals', 'dayof'].includes(p)) {
      pb.seek(DATA.THREAD.length);
      const id = setTimeout(() => openSurface(p), 120);
      return () => clearTimeout(id);
    }
  }, []); // eslint-disable-line

  return (
    <div className="stage" style={styleVars}>
      {/* rail */}
      <aside className="rail">
        <div className="wordmark">Ellie<span className="dot">.</span></div>
        <div className="rail-tag">A planner you text</div>

        <div className="rail-lede">The agent that <em>books your wedding</em> while you sleep.</div>
        <div className="rail-sub">
          Maya &amp; Daniel are planning 80 guests in Whistler on a $45K budget. Watch their whole wedding get handled — over text. Tap a chapter to jump in.
        </div>

        <nav className="journey">
          {chapters.map((c, i) => (
            <button key={c.id} className={`chapter ${activeChapter.id === c.id ? 'active' : ''}`} onClick={() => onChapter(c)}>
              <span className="num">{String(i + 1).padStart(2, '0')}</span>
              <span className="c-text" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span className="c-label">{c.label}</span>
                <span className="c-sub">{c.sub}</span>
              </span>
            </button>
          ))}
        </nav>

        <div className="rail-foot">
          A working prototype · iMessage is the front door, the web links are the visual layer.<br />
          Tap link cards in the thread, or drop your own venue photos into any image.
        </div>
      </aside>

      {/* phone */}
      <div className="phone-col" ref={phoneRef}>
        <div className="phone-scaler" style={{ width: 402 * scale, height: 874 * scale }}>
          <div style={{ width: 402, height: 874, transformOrigin: 'top left', transform: `scale(${scale})` }}>
            <IOSDevice width={402} height={874}>
              <div style={{ position: 'absolute', inset: 0 }}>
                <div style={{ position: 'absolute', inset: 0 }} onClick={pb.playing && pb.revealed < pb.total ? pb.advance : undefined}>
                  <EllieThread
                    thread={DATA.THREAD}
                    revealed={pb.revealed}
                    typing={pb.typing}
                    treatment={t.chatTreatment}
                    onOpenSurface={openSurface}
                  />
                </div>
                {sheet && <Sheet surface={sheet.surface} closing={sheet.closing} layout={t.proposalLayout} onClose={closeSheet} />}
              </div>
            </IOSDevice>
          </div>
        </div>

        <Transport pb={pb} chapterLabel={activeChapter.label} />
      </div>

      {/* tweaks */}
      <TweaksPanel>
        <TweakSection label="Ellie's chat treatment" />
        <div className="tweak-note">How Ellie shows up in the thread — a contact you text, a branded assistant, or an editorial concierge.</div>
        <TweakRadio label="Style" value={t.chatTreatment}
          options={['contact', 'branded', 'concierge']}
          onChange={(v) => setTweak('chatTreatment', v)} />

        <TweakSection label="Proposal board layout" />
        <TweakRadio label="Layout" value={t.proposalLayout}
          options={['cards', 'table', 'swipe']}
          onChange={(v) => { setTweak('proposalLayout', v); openSurface('proposals'); }} />

        <TweakSection label="Color direction" />
        <TweakSelect label="Palette" value={t.palette}
          options={Object.keys(PALETTES)} onChange={(v) => setTweak('palette', v)} />

        <TweakSection label="Type direction" />
        <TweakSelect label="Typeface" value={t.typeface}
          options={Object.keys(TYPEFACES)} onChange={(v) => setTweak('typeface', v)} />
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
