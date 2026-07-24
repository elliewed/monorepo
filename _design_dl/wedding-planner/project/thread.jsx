// thread.jsx — iMessage chat surface (presentational). Playback state lives in App.
// Exports: EllieThread

function EllieAvatar({ size = 50 }) {
  return (
    <div className="av-mono" style={{ width: size, height: size, fontSize: size * 0.44 }}>E</div>
  );
}

function Reaction({ emoji, side }) {
  return <div className={`reaction ${side}`}>{emoji}</div>;
}

function LinkCard({ card, onOpen }) {
  return (
    <div className="row in">
      <div className="link-card" onClick={(e) => { e.stopPropagation(); onOpen(card.surface); }} role="button">
        <div className="lc-vis">
          <span className="open-pill">Open ↗</span>
          <h4>{card.title}</h4>
        </div>
        <div className="lc-body">
          <div className="lc-sub">{card.sub}</div>
          <div className="lc-url">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20M12 2c2.5 2.5 4 6 4 10s-1.5 7.5-4 10c-2.5-2.5-4-6-4-10s1.5-7.5 4-10z" stroke="currentColor" strokeWidth="1.5"/></svg>
            {card.tag}
          </div>
        </div>
      </div>
    </div>
  );
}

function TypingRow({ treatment }) {
  const showAv = treatment === 'branded';
  return (
    <div className="row in" style={{ alignItems: 'flex-end', gap: 6, marginTop: 8 }}>
      {showAv && <div className="av-side">E</div>}
      <div className="typing"><span></span><span></span><span></span></div>
    </div>
  );
}

function EllieThread({ thread, revealed, typing, treatment, onOpenSurface }) {
  const bodyRef = React.useRef(null);

  // reactions: a tapback on message i applies to bubble i-1
  const reactions = React.useMemo(() => {
    const m = {};
    thread.forEach((msg, i) => { if (msg.tapback && i > 0) m[i - 1] = msg.tapback; });
    return m;
  }, [thread]);

  React.useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [revealed, typing]);

  const items = thread.slice(0, revealed);

  return (
    <div className={`chat-screen ${treatment}`}>
      {/* header */}
      <div className="chat-header">
        <div className="chat-header-inner">
          <div className="chat-back">
            <span style={{ marginTop: -2 }}>‹</span>
            <span className="badge">7</span>
          </div>
          <div className="chat-actions">
            <svg width="26" height="18" viewBox="0 0 26 18" fill="none"><rect x="1" y="2" width="17" height="14" rx="3.5" stroke="currentColor" strokeWidth="1.7"/><path d="M18 7l6-3.5v11L18 11z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/></svg>
          </div>
          <EllieAvatar size={50} />
          <div className="chat-name">
            Ellie
            <svg width="6" height="9" viewBox="0 0 6 9" fill="none"><path d="M1 1l4 3.5L1 8" stroke="#B0B0B5" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
        </div>
      </div>

      {/* body */}
      <div className="chat-body" ref={bodyRef}>
        <div className="day-stamp">iMessage · <b>Today</b> 2:14 PM</div>

        {items.map((msg, i) => {
          const prev = thread[i - 1];
          const next = thread[i + 1];
          const newGroup = !prev || prev.from !== msg.from;

          if (msg.kind === 'link') {
            return <LinkCard key={i} card={msg.card} onOpen={onOpenSurface} />;
          }

          const isOut = msg.from === 'me';
          // tail = last visible bubble of a same-sender run (cards break the run)
          const isTail = !next || i + 1 >= revealed || next.from !== msg.from || next.kind === 'link';
          const showSideAv = treatment === 'branded' && !isOut;

          const ellieTag = treatment === 'concierge' && !isOut && newGroup
            ? <div className="ellie-tag">Ellie</div> : null;

          const bubble = (
            <div className={`bubble ${isOut ? 'out' : 'in'} ${isTail ? 'tail' : ''}`}>
              {msg.text}
              {reactions[i] && <Reaction emoji={reactions[i]} side={isOut ? 'out' : 'in'} />}
            </div>
          );

          if (showSideAv) {
            return (
              <div key={i}>
                {ellieTag}
                <div className={`row in ${newGroup ? 'grp-gap' : ''}`} style={{ alignItems: 'flex-end', gap: 6 }}>
                  {isTail ? <div className="av-side">E</div> : <div style={{ width: 26, flexShrink: 0 }} />}
                  {bubble}
                </div>
              </div>
            );
          }

          return (
            <div key={i}>
              {ellieTag}
              <div className={`row ${isOut ? 'out' : 'in'} ${newGroup && !ellieTag ? 'grp-gap' : ''}`}>
                {bubble}
              </div>
            </div>
          );
        })}

        {typing && <TypingRow treatment={treatment} />}
        <div style={{ height: 4 }} />
      </div>

      {/* composer */}
      <div className="composer">
        <div className="plus">
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none"><circle cx="13" cy="13" r="12" stroke="#C7C7CC" strokeWidth="1.4"/><path d="M13 8v10M8 13h10" stroke="#8A8A8E" strokeWidth="1.6" strokeLinecap="round"/></svg>
        </div>
        <div className="field">iMessage</div>
        <div className="send">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M12 19V5M12 5l-6 6M12 5l6 6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { EllieThread, EllieAvatar });
