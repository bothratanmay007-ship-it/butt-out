import { useEffect, useState, type ReactNode } from 'react';

const SUN_RAYS = [[50, 33, 50, 23], [27, 44, 20, 37], [73, 44, 80, 37], [18, 58, 10, 56], [82, 58, 90, 56]];

// Sunrise mark (in-app logo). onDark draws the horizon in white.
export function Phoenix({ size = 64, onDark, className }: { size?: number; onDark?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d="M24 68 A26 26 0 0 1 76 68 Z" fill="#ff6a1a" />
      <rect x="14" y="70" width="72" height="7" rx="3.5" fill={onDark ? '#fff' : 'var(--ink)'} />
      <g stroke="#ff6a1a" strokeWidth="6" strokeLinecap="round">
        {SUN_RAYS.map(([a, b, c, d], i) => <line key={i} x1={a} y1={b} x2={c} y2={d} />)}
      </g>
    </svg>
  );
}

export function AppIcon({ size = 88 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ borderRadius: size * 0.225, display: 'block' }}>
      <rect width="100" height="100" fill="#fff1dc" />
      <path d="M24 68 A26 26 0 0 1 76 68 Z" fill="#ff6a1a" />
      <rect x="14" y="70" width="72" height="7" rx="3.5" fill="#1c1c1e" />
      <g stroke="#ff6a1a" strokeWidth="6" strokeLinecap="round">
        {SUN_RAYS.map(([a, b, c, d], i) => <line key={i} x1={a} y1={b} x2={c} y2={d} />)}
      </g>
    </svg>
  );
}

export function Ring({ value, max, over, children }: { value: number; max: number; over: boolean; children: ReactNode }) {
  const r = 44, c = 2 * Math.PI * r;
  const used = max > 0 ? Math.min(1, value / max) : value > 0 ? 1 : 0;
  return (
    <div className={'ring' + (over ? ' over' : '')}>
      <svg viewBox="0 0 100 100">
        <defs>
          <linearGradient id="rg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffb21a" /><stop offset=".6" stopColor="#ff6a1a" /><stop offset="1" stopColor="#ff2d55" />
          </linearGradient>
        </defs>
        <circle className="track" cx="50" cy="50" r={r} fill="none" strokeWidth="9" />
        <circle className="arc" cx="50" cy="50" r={r} fill="none" strokeWidth="9" strokeLinecap="round"
          stroke={over ? 'var(--bad)' : 'url(#rg)'} strokeDasharray={`${Math.max(0.001, used * c)} ${c}`} />
      </svg>
      <div className="center">{children}</div>
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={typeof title === "string" ? title : undefined}>
        <div className="grab" />
        <div className="row between"><h2>{title}</h2><button className="btn sm" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </>
  );
}

export function Count({ to, ms = 900 }: { to: number; ms?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <span className="count">{v.toLocaleString('en-IN')}</span>;
}

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
export const Icons = {
  today: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" {...P} /><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" {...P} strokeWidth={3} /></svg>,
  squad: <svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2" {...P} /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" {...P} /><circle cx="17" cy="9.5" r="2.5" {...P} /><path d="M16 14.3c2.4.1 4 1.7 4.5 4.2" {...P} /></svg>,
  play: <svg viewBox="0 0 24 24"><path d="M7.5 8h9a4.5 4.5 0 0 1 4.3 5.8l-1 3.4a2.3 2.3 0 0 1-3.9.9L14 16h-4l-1.9 2.1a2.3 2.3 0 0 1-3.9-.9l-1-3.4A4.5 4.5 0 0 1 7.5 8z" {...P} /><path d="M8 11v3M6.5 12.5h3" {...P} /><circle cx="15.5" cy="11.5" r=".6" {...P} /><circle cx="17" cy="13.5" r=".6" {...P} /></svg>,
  plans: <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3" {...P} /><path d="M3.5 10h17M8 3v4M16 3v4" {...P} /></svg>,
  me: <svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.8" {...P} /><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" {...P} /></svg>,
  bell: <svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" {...P} /><path d="M10 20.5a2 2 0 0 0 4 0" {...P} /></svg>,
};

export const HOBBY_EMOJIS = ['🎸', '🏊', '🧗', '🏺', '🎨', '📚', '🏋️', '🧘', '🥾', '🚴', '🎧', '🎹', '📷', '🍳', '♟️', '⚽', '🏸', '🎾', '🛹', '✍️', '🎮', '🌱', '🥋', '✨'];

import { AVATARS, avatarIndex, avatarKey, avatarUri } from './avatars';
export function Av({ v, size = 20 }: { v?: string | null; size?: number }) {
  const i = avatarIndex(v);
  if (i === null) return <>{v ?? ''}</>;
  return <img className="av-img" src={avatarUri(i)} alt="" width={size} height={size} draggable={false} />;
}
export function AvatarPicker({ value, onPick, taken = [] }: { value: string; onPick: (v: string) => void; taken?: string[] }) {
  return <div className="avpick">{AVATARS.map((_, i) => {
    const k = avatarKey(i), busy = taken.includes(k) && k !== value;
    return <button key={k} type="button" disabled={busy} className={value === k ? 'on' : ''} onClick={() => onPick(k)} aria-label={`Avatar ${i + 1}`}>
      <img src={avatarUri(i)} alt="" draggable={false} />{busy && <span className="taken">taken</span>}</button>;
  })}</div>;
}
export const randomAvatar = (taken: string[] = []) => {
  const free = AVATARS.map((_, i) => avatarKey(i)).filter((k) => !taken.includes(k));
  return free[Math.floor(Math.random() * free.length)] ?? avatarKey(0);
};

// Hard refresh: drop cached copies and load the newest version.
export async function hardRefresh() {
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch { /* no cache api */ }
  try { const rs = await navigator.serviceWorker?.getRegistrations(); await Promise.all((rs ?? []).map((r) => r.update().catch(() => undefined))); } catch { /* ignore */ }
  const u = new URL(location.href); u.searchParams.set('r', String(Date.now()));
  location.replace(u.toString());
}

// The page itself never scrolls (keeps the tab bar rock-steady on iPhone); the .app area does.
export function scrollTop(smooth = false) {
  const el = document.querySelector('.app');
  if (el) el.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' }); else window.scrollTo({ top: 0 });
}
