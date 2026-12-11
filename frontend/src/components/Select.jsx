import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const same = (a, b) => String(a ?? '') === String(b ?? '');

/**
 * A drop-down in the site's style, instead of the browser's own list.
 *
 * options: [{ value, label, icon?, hint?, disabled? }]; onChange gets the option's value as given
 * (numbers stay numbers, null stays null). Works with <label htmlFor={id}>, the keyboard
 * (arrows, Home/End, Enter, Esc, typing a letter jumps to it) and screen readers (listbox).
 *
 * variant: 'field' (looks like the form inputs), 'pill' (small, in table rows), 'round' (white pill)
 * icon: shown in the field when the chosen option has no icon of its own (e.g. a clock)
 * insidePopup: the select sits in another pop-up (e.g. the date picker) that closes on outside
 *   clicks; a click in this menu then doesn't count as outside it
 */
export default function Select({
  id, value, onChange, options, label, placeholder = 'Choose…', disabled = false,
  variant = 'field', size, className = '', renderValue, icon, menuClassName = '', insidePopup = false,
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const listId = useRef(`hs-select-${Math.random().toString(36).slice(2, 9)}`).current;

  const selectedIndex = options.findIndex((o) => same(o.value, value));
  const selected = options[selectedIndex];

  // The menu sits on top of the page, so faded rows, cards or scroll areas can't hide or cut it
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = buttonRef.current.getBoundingClientRect();
      const roomBelow = window.innerHeight - r.bottom;
      const below = roomBelow > 220 || roomBelow > r.top;
      setPos({
        left: Math.min(r.left, window.innerWidth - Math.max(r.width, 200) - 8),
        minWidth: Math.max(r.width, variant === 'pill' ? 180 : 0),
        top: below ? r.bottom + 6 : undefined,
        bottom: below ? undefined : window.innerHeight - r.top + 6,
        maxHeight: Math.max(160, Math.min(320, (below ? roomBelow : r.top) - 16)),
      });
    };
    place();
    const onDown = (e) => {
      if (!buttonRef.current?.contains(e.target) && !listRef.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open, variant]);

  useEffect(() => {
    if (open) setActive(Math.max(0, selectedIndex));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && pos) listRef.current?.focus({ preventScroll: true });
  }, [open, pos]);

  // Long lists: open with the chosen option in the middle, then keep the highlighted one in view
  const centred = useRef(false);
  useEffect(() => {
    if (!open) {
      centred.current = false;
      return;
    }
    const el = listRef.current?.querySelector(`[data-index="${active}"]`);
    if (!el) return;
    if (!centred.current) {
      const list = listRef.current;
      list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.offsetHeight / 2;
      centred.current = true;
    } else {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, active, pos]);

  function choose(o) {
    if (!o || o.disabled) return;
    setOpen(false);
    buttonRef.current?.focus();
    if (!same(o.value, value)) onChange(o.value);
  }

  const step = (from, dir) => {
    for (let i = 1; i <= options.length; i += 1) {
      const n = (from + dir * i + options.length) % options.length;
      if (!options[n].disabled) return n;
    }
    return from;
  };

  function jumpTo(char) {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + char.toLowerCase(), at: now };
    const i = options.findIndex((o) => !o.disabled && String(o.label).toLowerCase().startsWith(typed.current.text));
    if (i >= 0) setActive(i);
  }

  function onListKey(e) {
    if (e.key === 'ArrowDown') setActive((i) => step(i, 1));
    else if (e.key === 'ArrowUp') setActive((i) => step(i, -1));
    else if (e.key === 'Home') setActive(step(-1, 1));
    else if (e.key === 'End') setActive(step(options.length, -1));
    else if (e.key === 'Enter' || e.key === ' ') choose(options[active]);
    else if (e.key === 'Escape') {
      e.stopPropagation(); // close only this list, not the pop-up it sits in
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
      return;
    } else if (e.key.length === 1 && /\S/.test(e.key)) jumpTo(e.key);
    else return;
    e.preventDefault();
  }

  return (
    <div className={`hs-select hs-select-${variant} ${size ? `hs-select-${size}` : ''} ${className}`}>
      <button
        ref={buttonRef} id={id} type="button" disabled={disabled}
        className={`hs-select-trigger ${selected ? '' : 'hs-select-empty'}`}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={label ? `${label}: ${selected ? selected.label : placeholder}` : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {(selected?.icon || icon) && <span className="hs-select-icon">{selected?.icon || icon}</span>}
        <span className="hs-select-value">{selected ? (renderValue ? renderValue(selected) : selected.label) : placeholder}</span>
        <svg className="hs-select-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && pos && createPortal(
        <ul
          ref={listRef} id={listId} className={`hs-select-menu ${menuClassName}`} role="listbox" tabIndex={-1} style={pos}
          aria-label={label} aria-activedescendant={`${listId}-${active}`} onKeyDown={onListKey}
          // the menu is portalled to <body>: keep the pop-up around the select open
          onMouseDown={insidePopup ? (e) => e.nativeEvent.stopPropagation() : undefined}
        >
          {options.map((o, i) => {
            const isSelected = i === selectedIndex;
            return (
              <li
                key={String(o.value ?? '') + i} id={`${listId}-${i}`} data-index={i} role="option"
                aria-selected={isSelected} aria-disabled={o.disabled || undefined}
                className={`${i === active ? 'active' : ''} ${isSelected ? 'selected' : ''} ${o.disabled ? 'disabled' : ''}`}
                onMouseEnter={() => !o.disabled && setActive(i)}
                onClick={() => choose(o)}
              >
                {o.icon && <span className="hs-select-icon">{o.icon}</span>}
                <span className="hs-select-text">
                  <span>{o.label}</span>
                  {o.hint && <small>{o.hint}</small>}
                </span>
                {isSelected && (
                  <svg className="hs-select-check" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                    <path d="M3 7.3 5.8 10 11 4.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>,
        document.body
      )}
    </div>
  );
}

/** A coloured dot for an option (category, priority...). */
export const Dot = ({ color, className = '' }) => (
  <i className={`hs-select-dot ${className}`} style={color ? { background: color } : undefined} aria-hidden="true" />
);
