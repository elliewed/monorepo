// plan-fields.jsx — reusable structured-form fields for the Ellie intake.
// Exports: Field, TextField, Select, MultiSelect, useClickOutside, Chev, Check
const { useState, useEffect, useRef, useCallback } = React;

function useClickOutside(onOut) {
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onOut(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onOut]);
  return ref;
}

function Chev() {
  return <svg className="chev" width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}
function Check() {
  return <svg className="so-check" width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

// normalize option -> { value, label, hint }
function norm(o) { return typeof o === 'string' ? { value: o, label: o } : o; }

function Field({ label, optional, full, children }) {
  return (
    <div className={`field${full ? ' col-2' : ''}`}>
      <div className="field-label">{label}{optional && <span className="opt">Optional</span>}</div>
      {children}
    </div>
  );
}

function TextField({ value, onChange, placeholder, type = 'text' }) {
  return <input className="txt" type={type} value={value} placeholder={placeholder}
    onChange={(e) => onChange(e.target.value)} />;
}

function Select({ value, options, placeholder = 'Select…', onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(useCallback(() => setOpen(false), []));
  const opts = options.map(norm);
  const cur = opts.find((o) => o.value === value);
  return (
    <div className="sel" ref={ref}>
      <button className={`sel-btn${open ? ' open' : ''}${cur ? ' filled' : ''}`} onClick={() => setOpen((o) => !o)}>
        <span className="sel-val">
          <span>{cur ? cur.label : placeholder}</span>
          {cur && cur.hint && <span className="sv-hint">{cur.hint}</span>}
        </span>
        <Chev />
      </button>
      {open && (
        <div className="sel-pop">
          {opts.map((o) => (
            <button key={o.value} className={`sel-opt${o.value === value ? ' on' : ''}`}
              onClick={() => { onChange(o.value); setOpen(false); }}>
              <span className="so-main">
                <span>{o.label}</span>
                {o.hint && <span className="so-hint">{o.hint}</span>}
              </span>
              <Check />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MultiSelect({ value = [], options, placeholder = 'Select any that apply…', max, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(useCallback(() => setOpen(false), []));
  const opts = options.map(norm);
  const toggle = (v) => {
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!max || value.length < max) onChange([...value, v]);
  };
  const labelFor = (v) => { const o = opts.find((x) => x.value === v); return o ? o.label : v; };
  return (
    <div className="sel" ref={ref}>
      <button className={`sel-btn${open ? ' open' : ''}${value.length ? ' filled' : ''}`} onClick={() => setOpen((o) => !o)}>
        {value.length === 0
          ? <span className="sel-val"><span>{placeholder}</span></span>
          : <span className="sel-chips">
              {value.map((v) => (
                <span key={v} className="chip" onClick={(e) => { e.stopPropagation(); toggle(v); }}>
                  {labelFor(v)}<span className="x">×</span>
                </span>
              ))}
            </span>}
        <Chev />
      </button>
      {open && (
        <div className="sel-pop">
          {max && <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', padding: '4px 12px 8px', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Choose up to {max}</div>}
          {opts.map((o) => {
            const on = value.includes(o.value);
            const disabled = !on && max && value.length >= max;
            return (
              <button key={o.value} className={`sel-opt${on ? ' on' : ''}`} disabled={disabled}
                style={disabled ? { opacity: 0.4, cursor: 'not-allowed' } : null}
                onClick={() => toggle(o.value)}>
                <span className="so-main">
                  <span>{o.label}</span>
                  {o.hint && <span className="so-hint">{o.hint}</span>}
                </span>
                <Check />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

Object.assign(window, { Field, TextField, Select, MultiSelect, useClickOutside });
