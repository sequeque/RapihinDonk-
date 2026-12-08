"use client";
import { flushSync } from "react-dom";

/** Ikon & logo sebagai SVG sprite (dimuat sekali). */
export function Sprite() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <linearGradient id="lg-main" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6d7cff" /><stop offset=".5" stopColor="#c026d3" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
        <linearGradient id="lg-line" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#6d7cff" /><stop offset="1" stopColor="#c026d3" /></linearGradient>
      </defs>
      <symbol id="logo" viewBox="0 0 40 40">
        <rect width="40" height="40" rx="11.5" fill="url(#lg-main)" />
        <rect x="1" y="1" width="38" height="38" rx="10.5" fill="none" stroke="#fff" strokeOpacity=".25" />
        <rect x="12.5" y="9.5" width="17" height="22" rx="3.5" fill="#fff" opacity=".35" transform="rotate(-9 21 20.5)" />
        <rect x="11" y="9" width="18" height="23" rx="3.5" fill="#fff" />
        <path className="wave" d="M15 15.5c1.3-1.6 2.6 1.6 4 0s2.6-1.6 4 0 1.6 1 2 .5" fill="none" stroke="url(#lg-line)" strokeWidth="2" strokeLinecap="round" />
        <path d="M15 20h10M15 24h6.5" stroke="url(#lg-line)" strokeWidth="2" strokeLinecap="round" />
        <path d="M22.5 27.2l1.6 1.6 3.2-3.4" fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path className="spark" d="M31 3.5c.5 2.6 1.9 4 4.5 4.5-2.6.5-4 1.9-4.5 4.5-.5-2.6-1.9-4-4.5-4.5 2.6-.5 4-1.9 4.5-4.5z" fill="#fff" />
      </symbol>
      <symbol id="i-mom" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M9 3.5V5h6V3.5M8.5 10h7M8.5 13.5h7M8.5 17h4" /></symbol>
      <symbol id="i-cert" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="9" r="5.5" /><path d="m9 13.8-1.5 7.2L12 18.5l4.5 2.5-1.5-7.2" /><path d="m10 9 1.4 1.4L14.2 7.6" /></symbol>
      <symbol id="i-surat" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></symbol>
      <symbol id="i-lap" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></symbol>
      <symbol id="i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></symbol>
      <symbol id="i-back" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></symbol>
      <symbol id="i-dl" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16" /></symbol>
      <symbol id="i-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></symbol>
      <symbol id="i-print" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z" /></symbol>
      <symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></symbol>
      <symbol id="i-cal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></symbol>
      <symbol id="i-clock" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></symbol>
      <symbol id="i-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></symbol>
      <symbol id="i-text" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7V5h16v2M12 5v14M9 19h6" /></symbol>
      <symbol id="i-layers" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></symbol>
      <symbol id="i-upload" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0-4 4m4-4 4 4M4 20h16" /></symbol>
      <symbol id="i-sparkle" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c.8 4.6 3.4 7.2 8 8-4.6.8-7.2 3.4-8 8-.8-4.6-3.4-7.2-8-8 4.6-.8 7.2-3.4 8-8z" /></symbol>
      <symbol id="i-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></symbol>
      <symbol id="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></symbol>
      <symbol id="i-moon" viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></symbol>
    </svg>
  );
}

export const Icon = ({ name, className, style }) => <svg className={className} style={style} aria-hidden="true"><use href={`#${name}`} /></svg>;

export function Logo({ onClick, small }) {
  return (
    <button type="button" className="logo" onClick={onClick} aria-label="RapihinDonk! — beranda">
      <svg className="mark" style={small ? { width: 26, height: 26 } : undefined}><use href="#logo" /></svg>
      <span className="wm" style={small ? { fontSize: 15 } : undefined}>Rapihin<span className="d">Donk</span><span className="x">!</span></span>
    </button>
  );
}

const reduceMotion = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Tombol mode terang/gelap dengan efek lingkaran yang menyebar dari tombol. */
export function ThemeToggle({ style }) {
  function toggle(e) {
    const html = document.documentElement;
    const next = html.dataset.theme === "dark" ? "light" : "dark";
    const apply = () => { html.dataset.theme = next; try { localStorage.setItem("rd-theme", next); } catch {} };
    if (!document.startViewTransition || reduceMotion()) return apply();
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    html.classList.add("theme-vt");
    const t = document.startViewTransition(apply);
    t.ready.then(() => html.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] },
      { duration: 650, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" }));
    t.finished.finally(() => html.classList.remove("theme-vt"));
  }
  return (
    <button type="button" className="tt" onClick={toggle} aria-label="Ganti mode terang/gelap" style={style}>
      <Icon name="i-moon" className="bgi l" /><Icon name="i-sun" className="bgi r" />
      <span className="knob"><Icon name="i-moon" className="moon" /><Icon name="i-sun" className="sun" /></span>
    </button>
  );
}

/** Pilihan bertombol (segmented). items: [[value, label], ...] */
export function Seg({ value, onChange, items, style }) {
  return (
    <div className="seg" role="radiogroup" style={style}>
      {items.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Chips({ value, onChange, items }) {
  return (
    <div className="chips-sel" role="radiogroup">
      {items.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

/** Transisi antar tampilan memakai View Transitions API (dengan cadangan animasi CSS). */
export function transition(update) {
  if (typeof document === "undefined" || !document.startViewTransition || reduceMotion()) {
    update();
    requestAnimationFrame(() => {
      const el = document.querySelector(".view");
      if (el) { el.classList.remove("enter"); void el.offsetWidth; el.classList.add("enter"); }
    });
    return Promise.resolve();
  }
  return document.startViewTransition(() => flushSync(update)).finished;
}
