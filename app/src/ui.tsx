import { useEffect, useState, type ReactNode } from 'react';

export const PHOENIX = {
  body: 'M50 31 C58 38 59 52 50 63 C41 52 42 38 50 31 Z',
  left: 'M47 47 C37 45 25 37 15 21 C22 25 27 26 31 26 C26 22 23 16 23 9 C30 18 35 23 40 26 C37 21 37 15 39 10 C44 21 47 32 48 41 Z',
  right: 'M53 47 C63 45 75 37 85 21 C78 25 73 26 69 26 C74 22 77 16 77 9 C70 18 65 23 60 26 C63 21 63 15 61 10 C56 21 53 32 52 41 Z',
  head: 'M50 23 C53.5 23 56 25.5 56 29 C56 32.5 53.5 35 50 35 C46.5 35 44 32.5 44 29 C44 25.5 46.5 23 50 23 Z M50 24 C49 19 50.5 15 53 12 C52.5 16 53.5 19 55 21 Z',
  tail: 'M50 58 C57 66 61 77 59 91 C56 83 53 79 50.5 77 C51.5 82 51 87 50 93 C49 87 48.5 82 49.5 77 C47 79 44 83 41 91 C39 77 43 66 50 58 Z',
};

export function Phoenix({ size = 64, mono, className }: { size?: number; mono?: string; className?: string }) {
  const id = 'pg' + size + (mono ?? '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ff2d55" /><stop offset=".55" stopColor="#ff6a1a" /><stop offset="1" stopColor="#ffb21a" />
        </linearGradient>
      </defs>
      <g fill={mono ?? `url(#${id})`}>
        <path d={PHOENIX.left} /><path d={PHOENIX.right} /><path d={PHOENIX.body} /><path d={PHOENIX.head} /><path d={PHOENIX.tail} />
      </g>
    </svg>
  );
}

export function AppIcon({ size = 88 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ borderRadius: size * 0.225, display: 'block' }}>
      <defs>
        <linearGradient id="ai" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb21a" /><stop offset=".5" stopColor="#ff6a1a" /><stop offset="1" stopColor="#ff2d55" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill="url(#ai)" />
      <g fill="#fff" transform="translate(50 52) scale(.78) translate(-50 -52)">
        <path d={PHOENIX.left} /><path d={PHOENIX.right} /><path d={PHOENIX.body} /><path d={PHOENIX.head} /><path d={PHOENIX.tail} />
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

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={title}>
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
  hobbies: <svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z" {...P} /></svg>,
  plans: <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3" {...P} /><path d="M3.5 10h17M8 3v4M16 3v4" {...P} /></svg>,
  me: <svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.8" {...P} /><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" {...P} /></svg>,
  bell: <svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" {...P} /><path d="M10 20.5a2 2 0 0 0 4 0" {...P} /></svg>,
};

export const EMOJIS = ['🦅', '🔥', '😎', '🐯', '🦊', '🐺', '🦁', '🐼', '🐸', '🐙', '🦄', '🐲', '👑', '🚀', '⚡', '🌊'];
export const HOBBY_EMOJIS = ['🎸', '🏊', '🧗', '🏺', '🎨', '📚', '🏋️', '🧘', '🥾', '🚴', '🎧', '🎹', '📷', '🍳', '♟️', '⚽', '🏸', '🎾', '🛹', '✍️', '🎮', '🌱', '🥋', '✨'];
