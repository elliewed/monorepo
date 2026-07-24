// planner-primitives.jsx — shared UI, warm-editorial restyle.
const { useState, useEffect, useRef, useMemo, useCallback } = React;

function Icon({ name, className = "", strokeWidth = 1.75, size }) {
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

// status taxonomy: drafted | sent | hold | counter | talk | confirmed | pass
function StatusPill({ status, size = "sm", flashing = false }) {
  const map = {
    drafted:   { label: "Drafted",   bg: "bg-gold/15",   fg: "text-gold",  dot: "bg-gold" },
    sent:      { label: "Sent",      bg: "bg-line",      fg: "text-mute",  dot: "bg-mute2 pulse-dot" },
    hold:      { label: "On hold",   bg: "bg-clay/15",   fg: "text-clay",  dot: "bg-clay pulse-dot" },
    counter:   { label: "Counter",   bg: "bg-plum/15",   fg: "text-plum",  dot: "bg-plum pulse-dot" },
    talk:      { label: "Wants a call", bg: "bg-sky/15", fg: "text-sky",   dot: "bg-sky pulse-dot" },
    confirmed: { label: "Confirmed", bg: "bg-pine",      fg: "text-paper2",dot: "bg-paper2" },
    pass:      { label: "Passed",    bg: "bg-line",      fg: "text-faint", dot: "bg-faint" },
    pending:   { label: "Pending",   bg: "bg-line",      fg: "text-mute",  dot: "bg-mute2" },
  };
  const s = map[status] || map.sent;
  const sz = size === "lg" ? "text-[11px] px-3 py-1.5" : "text-[10px] px-2.5 py-1";
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold tracking-wide uppercase rounded-full ${sz} ${s.bg} ${s.fg} ${flashing ? "flash-confirm" : ""}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`}></span>
      {s.label}
    </span>
  );
}

function Btn({ children, kind = "default", size = "md", icon, iconRight, onClick, disabled, className = "", type = "button" }) {
  const base = "inline-flex items-center justify-center gap-2 font-semibold tracking-wide transition-colors duration-150 select-none disabled:opacity-40 disabled:cursor-not-allowed rounded-xl";
  const sizes = { sm: "text-[12px] px-3 py-2", md: "text-[13px] px-4 py-2.5", lg: "text-[14px] px-6 py-3", xl: "text-[15px] px-7 py-4" };
  const kinds = {
    primary: "bg-pine text-paper2 hover:bg-pineDk",
    ghost: "border border-line2 text-ink hover:border-pine hover:text-pine bg-paper",
    danger: "bg-clay text-paper2 hover:bg-clay/90",
    bare: "text-mute hover:text-ink",
    solid: "bg-ink text-paper2 hover:bg-pine",
  };
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={`${base} ${sizes[size]} ${kinds[kind]} ${className}`}>
      {icon && <Icon name={icon} size={size === "lg" || size === "xl" ? 17 : 14} />}
      <span>{children}</span>
      {iconRight && <Icon name={iconRight} size={size === "lg" || size === "xl" ? 17 : 14} />}
    </button>
  );
}

// editorial eyebrow with rule
function SectionLabel({ children, num, className = "" }) {
  return (
    <div className={"flex items-center gap-3 " + className}>
      {num && <span className="font-mono text-[11px] text-clay font-semibold">[ {num} ]</span>}
      <h3 className="text-[11px] uppercase tracking-[0.2em] text-mute font-semibold">{children}</h3>
      <div className="flex-1 h-px bg-line2"></div>
    </div>
  );
}

function Kicker({ children, className = "" }) {
  return <div className={`font-mono text-[11px] text-clay uppercase tracking-[0.2em] ${className}`}>{children}</div>;
}

// big serif display title
function BigTitle({ kicker, children, className = "" }) {
  return (
    <div>
      {kicker && <Kicker className="mb-3">{kicker}</Kicker>}
      <h1 className={`font-display font-medium text-5xl lg:text-7xl tracking-tight leading-[1.08] pb-2 text-ink ${className}`}>{children}</h1>
    </div>
  );
}

// evidence stack — "why this fits"
function EvidenceStack({ items, size = "md", className = "" }) {
  if (!items || !items.length) return null;
  const text = size === "lg" ? "text-[13px]" : size === "sm" ? "text-[11px]" : "text-[12px]";
  const pad = size === "lg" ? "py-2.5" : "py-2";
  return (
    <ul className={`border-y border-line2 divide-y divide-line ${className}`}>
      {items.map((line, i) => (
        <li key={i} className={`flex items-center gap-3 ${pad}`}>
          <Icon name="check" size={13} className="text-pine shrink-0" />
          <span className={`${text} text-ink leading-tight`}>{line}</span>
        </li>
      ))}
    </ul>
  );
}

function Countdown({ until, prefix = "" }) {
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  const ms = Math.max(0, until - Date.now());
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return <span className="font-mono">{prefix}{h}h {m.toString().padStart(2, "0")}m</span>;
}

// venue image w/ warm placeholder fallback
function VenueImage({ src, name, className = "", textSize = "text-xl" }) {
  const [failed, setFailed] = useState(false);
  const bg = { backgroundImage: "linear-gradient(135deg, #2F4A3C 0%, #233A2D 100%)" };
  return (
    <div className={`relative overflow-hidden ${className}`} style={bg}>
      <div className="absolute inset-0 flex items-center justify-center p-3">
        <div className={`font-display uppercase tracking-tight text-paper2/30 ${textSize} leading-none text-center`}>{name}</div>
      </div>
      {src && !failed && (
        <img src={src} alt={name} onError={() => setFailed(true)} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
      )}
    </div>
  );
}

function Ticker({ items }) {
  const content = (
    <div className="flex items-center gap-10 px-5 whitespace-nowrap">
      {items.map((t, i) => (
        <span key={i} className="font-mono text-[11px] uppercase tracking-wide text-paper2/90 flex items-center gap-2">
          <span className="w-1 h-1 rounded-full bg-paper2/60"></span>{t}
        </span>
      ))}
    </div>
  );
  return (
    <div className="bg-pine text-paper2 py-2 overflow-hidden">
      <div className="marquee-track flex w-max">{content}{content}</div>
    </div>
  );
}

// avatar block — initial on a tinted square
function InitialAvatar({ name, className = "", tone = "pine" }) {
  const tones = { pine: "bg-pine text-paper2", clay: "bg-clay text-paper2", line: "bg-line2 text-ink" };
  return (
    <div className={`flex items-center justify-center font-display ${tones[tone]} ${className}`}>
      {(name || "?")[0]}
    </div>
  );
}

Object.assign(window, {
  Icon, StatusPill, Btn, SectionLabel, Kicker, BigTitle, EvidenceStack, Countdown, VenueImage, Ticker, InitialAvatar,
});
