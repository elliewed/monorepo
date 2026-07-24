// Shared primitives for RIDER prototype
const { useState, useEffect, useRef, useMemo, useCallback } = React;

// ---------- ICON ----------
// Renders a Lucide icon from the global `lucide` script.
function Icon({ name, className = "", strokeWidth = 2, size }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && window.lucide) {
      ref.current.innerHTML = "";
      const el = document.createElement("i");
      el.setAttribute("data-lucide", name);
      el.setAttribute("stroke-width", strokeWidth);
      ref.current.appendChild(el);
      window.lucide.createIcons({ attrs: { "stroke-width": strokeWidth } });
    }
  }, [name, strokeWidth]);
  const style = size ? { width: size, height: size, fontSize: size } : undefined;
  return <span ref={ref} className={"inline-flex items-center justify-center " + className} style={style} aria-hidden="true" />;
}

// ---------- STATUS PILL ----------
// New reply taxonomy (replaces queued/reaching/awaiting/confirmed/declined):
// drafted | sent | hold | counter | talk | confirmed | pass
// Legacy values are still accepted for back-compat (mapped silently).
function StatusPill({ status, size = "sm", flashing = false }) {
  const map = {
    drafted:   { label: "DRAFTED",   bg: "bg-amber/15",   fg: "text-amber",  dot: "bg-amber" },
    sent:      { label: "SENT",      bg: "bg-line2",      fg: "text-white",  dot: "bg-white" },
    hold:      { label: "HOLD",      bg: "bg-orange-500/20", fg: "text-orange-400", dot: "bg-orange-400 pulse-dot" },
    counter:   { label: "COUNTER",   bg: "bg-fuchsia-500/15", fg: "text-fuchsia-400", dot: "bg-fuchsia-400 pulse-dot" },
    talk:      { label: "WANTS A CALL", bg: "bg-sky-500/15", fg: "text-sky-400", dot: "bg-sky-400 pulse-dot" },
    confirmed: { label: "CONFIRMED", bg: "bg-acid",       fg: "text-ink",    dot: "bg-ink" },
    pass:      { label: "PASS",      bg: "bg-line2",      fg: "text-mute2",  dot: "bg-mute2" },
    // legacy aliases
    queued:    { label: "QUEUED",    bg: "bg-line2",      fg: "text-mute2",  dot: "bg-mute2" },
    reaching:  { label: "SENT",      bg: "bg-line2",      fg: "text-white",  dot: "bg-white pulse-dot" },
    awaiting:  { label: "WAITING",   bg: "bg-line2",      fg: "text-mute2",  dot: "bg-mute2 pulse-dot" },
    declined:  { label: "PASS",      bg: "bg-line2",      fg: "text-mute2",  dot: "bg-mute2" },
    locked:    { label: "LOCKED",    bg: "bg-acid",       fg: "text-ink",    dot: "bg-ink" },
    pending:   { label: "PENDING",   bg: "bg-line2",      fg: "text-mute2",  dot: "bg-mute2" },
  };
  const s = map[status] || map.sent;
  const sz = size === "lg" ? "text-[11px] px-3 py-1.5" : "text-[10px] px-2.5 py-1";
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono font-bold tracking-wider uppercase rounded-full ${sz} ${s.bg} ${s.fg} ${flashing ? "flash-confirm" : ""}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`}></span>
      {s.label}
    </span>
  );
}

// ---------- BUTTON ----------
function Btn({ children, kind = "default", size = "md", icon, iconRight, onClick, disabled, className = "", type = "button" }) {
  const base = "inline-flex items-center justify-center gap-2 font-bold uppercase tracking-wider transition-colors duration-150 select-none disabled:opacity-40 disabled:cursor-not-allowed";
  const sizes = {
    sm: "text-[11px] px-3 py-2",
    md: "text-xs px-4 py-2.5",
    lg: "text-sm px-6 py-3.5",
    xl: "text-base px-8 py-5",
  };
  const kinds = {
    primary: "bg-acid text-ink hover:bg-white",
    ghost: "border-2 border-line2 text-white hover:border-white hover:bg-white hover:text-ink",
    danger: "bg-pink text-white hover:bg-white hover:text-pink",
    bare: "text-mute2 hover:text-white",
    solid: "bg-white text-ink hover:bg-acid",
  };
  // sharp corners by default; full pill if className contains rounded-full
  const radius = /rounded/.test(className) ? "" : "rounded-none";
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={`${base} ${sizes[size]} ${kinds[kind]} ${radius} ${className}`}>
      {icon && <Icon name={icon} size={size === "lg" || size === "xl" ? 18 : 14} />}
      <span>{children}</span>
      {iconRight && <Icon name={iconRight} size={size === "lg" || size === "xl" ? 18 : 14} />}
    </button>
  );
}

// ---------- LABEL / SECTION HEADER ----------
function SectionLabel({ children, num, className = "" }) {
  return (
    <div className={"flex items-center gap-3 " + className}>
      {num && <span className="font-mono text-[11px] text-acid font-bold">[ {num} ]</span>}
      <h3 className="font-display text-[11px] uppercase tracking-[0.22em] text-mute2">{children}</h3>
      <div className="flex-1 h-px bg-line2"></div>
    </div>
  );
}

// ---------- MATCH SCORE ----------
function MatchScore({ value, size = "md" }) {
  const isMd = size === "md";
  return (
    <div className="inline-flex items-baseline gap-1">
      <span className={`font-display ${isMd ? "text-2xl" : "text-base"} text-acid leading-none`}>{value}</span>
      <span className="font-mono text-[10px] text-mute2">/100</span>
    </div>
  );
}

// ---------- KEY-VALUE ROW ----------
function KV({ k, v, accent = false }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 border-b border-line">
      <span className="font-mono text-[11px] uppercase tracking-wider text-mute2">{k}</span>
      <span className={`text-sm text-right ${accent ? "font-display text-acid" : "text-white"}`}>{v}</span>
    </div>
  );
}

// ---------- WHY THIS MATCH (expandable) ----------
function WhyMatch({ text, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-line">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between py-3 group">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute2 group-hover:text-white">Why this match</span>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={14} className="text-mute2 group-hover:text-white" />
      </button>
      {open && (
        <div className="pb-4 text-sm text-mute2 leading-relaxed">{text}</div>
      )}
    </div>
  );
}

// ---------- AVATAR (initial-based) ----------
function Avatar({ letter, size = 44, color = "bg-line2", text = "text-white" }) {
  return (
    <div className={`flex items-center justify-center font-display ${color} ${text} rounded-full`} style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {letter}
    </div>
  );
}

// ---------- TICKER (top of dashboard) ----------
function Ticker({ items }) {
  const content = (
    <div className="flex items-center gap-10 px-6 whitespace-nowrap">
      {items.map((t, i) => (
        <span key={i} className="font-mono text-[11px] uppercase tracking-wider text-ink/80">
          {t}
        </span>
      ))}
    </div>
  );
  return (
    <div className="bg-acid text-ink py-2 overflow-hidden border-y-2 border-ink">
      <div className="marquee-track flex w-max">
        {content}
        {content}
      </div>
    </div>
  );
}

// ---------- BIG DISPLAY HEADER ----------
function BigTitle({ kicker, children, size = "xl" }) {
  const sizes = {
    md: "text-3xl md:text-4xl",
    lg: "text-4xl md:text-5xl",
    xl: "text-5xl md:text-6xl lg:text-7xl",
  };
  return (
    <div>
      {kicker && <div className="font-mono text-[11px] text-acid uppercase tracking-[0.22em] mb-3">{kicker}</div>}
      <h1 className={`font-display ${sizes[size]} uppercase tracking-tight leading-[.92] text-white`}>{children}</h1>
    </div>
  );
}

// ---------- VENUE IMAGE (robust to load failures) ----------
// Renders a brutalist diagonal-stripe placeholder with the venue name behind every <img>.
// If the image fails to load, the placeholder stays visible — failed loads still look intentional.
function VenueImage({ src, name, className = "", textSize = "text-xl" }) {
  const [failed, setFailed] = useState(false);
  const stripeBg = {
    backgroundImage:
      "repeating-linear-gradient(45deg, #1a1a1a 0, #1a1a1a 14px, #0e0e0e 14px, #0e0e0e 28px)",
  };
  return (
    <div className={`relative bg-ink overflow-hidden ${className}`}>
      <div className="absolute inset-0 flex items-center justify-center" style={stripeBg}>
        <div
          className={`font-display uppercase tracking-tight text-white/30 ${textSize} leading-none text-center px-3`}
        >
          {name}
        </div>
      </div>
      {src && !failed && (
        <img
          src={src}
          alt={name}
          onError={() => setFailed(true)}
          className="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
        />
      )}
    </div>
  );
}

// ---------- EVIDENCE STACK ----------
// Replaces the numeric MatchScore. 3-4 short caps lines, hairline ruled.
function EvidenceStack({ items, size = "md", className = "" }) {
  if (!items || items.length === 0) return null;
  const text = size === "lg" ? "text-[12px]" : size === "sm" ? "text-[10px]" : "text-[11px]";
  const pad = size === "lg" ? "py-2" : "py-1.5";
  return (
    <ul className={`border-y border-line2 divide-y divide-line ${className}`}>
      {items.map((line, i) => (
        <li key={i} className={`flex items-center gap-2 ${pad}`}>
          <span className="text-acid font-mono text-[10px]">{String(i + 1).padStart(2, "0")}</span>
          <span className={`font-mono ${text} uppercase tracking-wider text-white leading-tight`}>{line}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------- COUNTDOWN ----------
// Renders a live "Hh Mm" countdown from now to a future timestamp.
function Countdown({ until, prefix = "" }) {
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 1000 * 30);
    return () => clearInterval(t);
  }, []);
  const ms = Math.max(0, until - Date.now());
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return <span className="font-mono">{prefix}{h}h {m.toString().padStart(2, "0")}m</span>;
}

Object.assign(window, {
  Icon, StatusPill, Btn, SectionLabel, MatchScore, KV, WhyMatch, Avatar, Ticker, BigTitle, VenueImage, EvidenceStack, Countdown,
});
