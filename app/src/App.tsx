import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import confetti from 'canvas-confetti';
import type { Session } from '@supabase/supabase-js';
import { AppCtx, type Tab, type PlansSeg, type Game } from './ctx';
import { live, makeDemo, sb, getSession, FN, type Api } from './api';
import { BADGES, level, half, inr, play, setSound, timeAgo, type State, type Gate } from './lib';
import { AppIcon, Phoenix, Icons, Sheet, Count, AvatarPicker, randomAvatar } from './ui';
import Today from './screens/Today';
import Squad from './screens/Squad';
import Play from './screens/Play';
import Plans from './screens/Plans';
import Me from './screens/Me';
import Craving from './Craving';
import Tour, { STEPS } from './Tour';
import Stats from './screens/Stats';
import JoinRequests from './screens/JoinRequests';
import { InstallSheet, isInstalled } from './screens/Setup';
import { LevelPicker } from './screens/VapeCheckin';
import { analyse, addDays, type Raw } from './insights';

const params = new URLSearchParams(location.search);
const DEMO_URL = params.has('demo');
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
if (params.get('join')) store.set('bo_join', params.get('join')!);
if (params.get('by')) store.set('bo_by', params.get('by')!);
if (params.has('r')) { params.delete('r'); history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '')); }
const pendingLog = params.get('log');
if (params.has('join') || params.has('log')) history.replaceState(null, '', location.pathname);

type Moment = { kind: 'close' | 'level' | 'badge'; data: Record<string, unknown> };

export default function App() {
  const demoApi = useMemo(() => makeDemo(), []);
  const [session, setSession] = useState<Session | null | undefined>(DEMO_URL ? null : undefined);
  const [data, setData] = useState<State | Gate | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('today');
  const [toastMsg, setToastMsg] = useState<{ text: string; undo?: () => void; id: number } | null>(null);
  const [bell, setBell] = useState(false);
  const [craving, setCraving] = useState<{ game?: Game; practice?: boolean } | null>(null);
  const [plansSeg, setPlansSeg] = useState<PlansSeg>('plans');
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [tourData, setTourData] = useState<State | null>(null);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [raw, setRaw] = useState<Raw | null>(null);
  const [installAsk, setInstallAsk] = useState(false);
  const [tourRaw, setTourRaw] = useState<Raw | null>(null);
  const autoTourDone = useRef(false);

  const touring = tourStep !== null;
  const api: Api = DEMO_URL || touring ? demoApi : live;

  const load = useCallback(async () => {
    try {
      const st = await (DEMO_URL ? demoApi : live).state();
      setData(st); setErr(null);
      if (st.member) void (DEMO_URL ? demoApi : live).call<Raw>('bo_insights').then(setRaw).catch(() => undefined);
    } catch (e) { setErr((e as Error).message); }
  }, [demoApi]);

  const loadTour = useCallback(async () => { setTourData((await demoApi.state()) as State); setTourRaw(await demoApi.call<Raw>('bo_insights')); }, [demoApi]);

  // auth
  useEffect(() => {
    if (DEMO_URL) { void load(); return; }
    void getSession().then((s) => setSession(s));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [load]);
  useEffect(() => { if (session) void load(); }, [session, load]);

  // live updates
  useEffect(() => {
    if (DEMO_URL || !session) return;
    let t: ReturnType<typeof setTimeout>;
    const soon = () => { clearTimeout(t); t = setTimeout(() => void load(), 500); };
    const ch = sb.channel('bo-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'feed' }, soon)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, soon)
      .subscribe();
    const vis = () => { if (document.visibilityState === 'visible') soon(); };
    document.addEventListener('visibilitychange', vis);
    const iv = setInterval(soon, 60000);
    return () => { void sb.removeChannel(ch); document.removeEventListener('visibilitychange', vis); clearInterval(iv); clearTimeout(t); };
  }, [session, load]);

  const toast = useCallback((text: string, undo?: () => void) => setToastMsg({ text, undo, id: Date.now() }), []);
  useEffect(() => { if (!toastMsg) return; const t = setTimeout(() => setToastMsg(null), toastMsg.undo ? 5000 : 2600); return () => clearTimeout(t); }, [toastMsg]);

  const s = touring ? tourData : data && data.member ? (data as State) : null;
  const rawNow = touring ? tourRaw : raw;
  const an = useMemo(() => (s && rawNow ? analyse(rawNow, s.me.id, Number(s.year.baseline), s.logs_today.reduce((a, l) => a + Number(l.qty), 0)) : null), [s, rawNow]);

  const act = useCallback(async <T,>(fn: string, args: Record<string, unknown> = {}, ok?: string): Promise<T | undefined> => {
    try {
      const r = await api.call<T>(fn, args);
      if (touring) await loadTour(); else await load();
      if (ok) toast(ok);
      if (touring && fn === 'bo_log' && STEPS[tourStep!]?.action === 'loghalf') setTimeout(() => setTourStep((n) => (n ?? 0) + 1), 900);
      return (r ?? (true as unknown)) as T;
    } catch (e) { toast((e as Error).message); return undefined; }
  }, [api, touring, tourStep, load, loadTour, toast]);

  const startTour = useCallback(() => { demoApi.reset(); void loadTour().then(() => { setTourStep(0); setTab('today'); }); }, [demoApi, loadTour]);
  const endTour = useCallback(() => {
    setTourStep(null); setTourData(null); setTab('today'); window.scrollTo({ top: 0 });
    if (!isInstalled()) setInstallAsk(true);
    if (!DEMO_URL && data?.member && !(data as State).me.tutorial_done) void live.call('bo_tutorial_done', { p_done: true }).then(load);
  }, [data, load]);

  // New version deployed? Reload when the app comes back to the front (home-screen apps often resume without reloading).
  useEffect(() => {
    if (DEMO_URL) return;
    const mine = [...document.scripts].map((x) => x.src).find((x) => /\/assets\/index-[^/]+\.js$/.test(x));
    if (!mine) return;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const html = await (await fetch(import.meta.env.BASE_URL + '?v=' + Date.now(), { cache: 'no-store' })).text();
        const m = /\/assets\/index-[^"']+\.js/.exec(html);
        if (m && !mine.endsWith(m[0])) location.reload();
      } catch { /* offline */ }
    };
    document.addEventListener('visibilitychange', check);
    const t = setInterval(check, 10 * 60e3);
    return () => { document.removeEventListener('visibilitychange', check); clearInterval(t); };
  }, []);

  // Opened from a notification: go to the right screen.
  useEffect(() => {
    if (!data?.member) return;
    const open = (go: string | null) => {
      if (!go) return;
      if (go === 'money') { setPlansSeg('hobbies'); setTab('plans'); } else if (['today', 'squad', 'play', 'plans', 'me'].includes(go)) setTab(go as Tab);
      void load();
    };
    if (params.get('go')) { open(params.get('go')); params.delete('go'); history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '')); }
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'go') open(new URL(e.data.url).searchParams.get('go')); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, [data?.member, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back from Google Calendar sign-in
  useEffect(() => {
    if (!data?.member || DEMO_URL || !params.get('gcal')) return;
    const ok = params.get('gcal') === 'ok';
    toast(ok ? '✅ Google Calendar connected. Your plans are in “BO Plans”.' : (params.get('msg') ?? 'Couldn’t connect Google Calendar.'));
    if (ok) play('win');
    setTab('me');
    params.delete('gcal'); params.delete('msg');
    history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : ''));
  }, [data, toast]);

  // first login → tour; android shortcut → log
  useEffect(() => {
    if (!data?.member || DEMO_URL) return;
    const st = data as State;
    setSound(st.me.sound);
    if (!st.me.tutorial_done && !autoTourDone.current) { autoTourDone.current = true; startTour(); }
    if (pendingLog && !store.get('bo_logged_' + pendingLog + Math.floor(Date.now() / 10000))) {
      store.set('bo_logged_' + pendingLog + Math.floor(Date.now() / 10000), '1');
      void live.call('bo_log', { p_qty: pendingLog === '0.5' ? 0.5 : 1, p_source: 'android' }).then(() => { toast('💧 Logged'); void load(); });
    }
  }, [data, startTour, toast, load]);

  // moments: day close, level up, new badge
  useEffect(() => {
    if (!data?.member || DEMO_URL || touring) return;
    const st = data as State, q: Moment[] = [];
    const lc = st.last_close;
    const seenClose = store.get('bo_seen_close');
    if (lc && seenClose !== lc.day) {
      if (seenClose && lc.confirmed !== false) q.push({ kind: 'close', data: { ...lc } });
      store.set('bo_seen_close', lc.day);
    }
    const lv = level(st.xp).index, seenLv = store.get('bo_level');
    if (seenLv !== null && lv > Number(seenLv)) q.push({ kind: 'level', data: { name: level(st.xp).name } });
    store.set('bo_level', String(lv));
    const mine = st.members.find((m) => m.id === st.me.id)?.badges ?? [];
    const seenB = store.get('bo_badges');
    if (seenB !== null) mine.filter((b) => !seenB.split(',').includes(b)).forEach((b) => q.push({ kind: 'badge', data: { badge: b } }));
    store.set('bo_badges', mine.join(','));
    if (q.length) setMoments((m) => [...m, ...q]);
  }, [data, touring]);

  useEffect(() => {
    const m = moments[0];
    if (!m) return;
    if (m.kind === 'level' || m.kind === 'badge' || (m.kind === 'close' && Number(m.data.over) === 0)) {
      play(m.kind === 'level' ? 'level' : 'win');
      try { void confetti({ particleCount: 140, spread: 80, origin: { y: 0.65 }, colors: ['#ffb21a', '#ff6a1a', '#ff2d55', '#ffffff'], zIndex: 80 }); } catch { /* no canvas */ }
    } else play('low');
  }, [moments]);

  const who = useCallback((id: string | null) => s?.members.find((m) => m.id === id), [s]);

  // ---------- screens before the app ----------
  if (session === undefined && !DEMO_URL) return <Splash />;
  if (!DEMO_URL && !session) return <Landing />;
  if (err && !data) return <ErrorView msg={err} retry={load} />;
  if (!data) return <Splash />;
  if (!data.member && !touring) return <Join gate={data as Gate} onDone={load} />;
  if (!s) return <Splash />;

  const unread = s.notifications.filter((n) => !n.read);
  const screens: Record<Tab, ReactElement> = {
    today: <Today onBell={() => { setBell(true); if (unread.length) void act('bo_mark_read'); }} />,
    squad: <Squad />, play: <Play />, plans: <Plans />, me: <Me />, stats: <Stats />,
  };

  return (
    <AppCtx.Provider value={{ s, api, tab, setTab, act, toast, who, openCraving: (game?: Game, practice?: boolean) => setCraving({ game, practice }), plansSeg, setPlansSeg, startTour, refresh: load, raw: rawNow, an }}>
      <div className="app">
        {(DEMO_URL || touring) && <div className="demo-band">{touring ? 'Tour · sample data, nothing here is saved' : 'Demo · sample data'}</div>}
        {screens[tab]}
      </div>
      <div className="tabbar">
        <nav>
          {(['today', 'squad', 'play', 'plans', 'me'] as Tab[]).map((t) => (
            <button key={t} className={tab === t || (t === 'today' && tab === 'stats') ? 'on' : ''} onClick={() => { setTab(t); window.scrollTo({ top: 0 }); play('tap'); }} aria-label={t}>
              {Icons[t as 'today']}<span>{t[0].toUpperCase() + t.slice(1)}</span>
            </button>
          ))}
        </nav>
      </div>

      {toastMsg && (
        <div className="toast" key={toastMsg.id} role="status">
          <span>{toastMsg.text}</span>
          {toastMsg.undo && <button onClick={() => { toastMsg.undo!(); setToastMsg(null); }}>Undo</button>}
        </div>
      )}

      {bell && (
        <Sheet title="Notifications" onClose={() => setBell(false)}>
          <JoinRequests />
          <section className="card tight"><div className="list">
            {s.notifications.length === 0 && <div className="muted small">Nothing yet.</div>}
            {s.notifications.map((n) => (
              <button key={n.id} style={{ width: '100%', textAlign: 'left' }} onClick={() => {
                setBell(false);
                if (n.kind === 'renewal' || n.kind === 'settle') setPlansSeg('hobbies'); else setPlansSeg('plans');
                setTab(n.kind === 'duel' || n.kind === 'join_request' ? (n.kind === 'duel' ? 'play' : 'squad') : ['invite', 'accept', 'settle', 'cancel', 'renewal'].includes(n.kind) ? 'plans' : 'today');
              }}>
                <div className="grow"><div className={n.read ? '' : 't'}>{n.text}</div><div className="s">{timeAgo(n.at)}</div></div>
                {!n.read && <span className="pill fire">new</span>}
                <span className="muted" aria-hidden="true">›</span>
              </button>
            ))}
          </div></section>
        </Sheet>
      )}

      {craving && <Craving game={craving.game} practice={craving.practice} onClose={() => setCraving(null)} />}
      {moments[0] && <MomentView m={moments[0]} next={() => setMoments((q) => q.slice(1))} price={s.year.price} />}
      {installAsk && !touring && <InstallSheet onClose={() => setInstallAsk(false)} />}
      {touring && <Tour step={tourStep!} setStep={setTourStep} setTab={setTab} setSeg={setPlansSeg} onEnd={endTour} />}
    </AppCtx.Provider>
  );
}

function MomentView({ m, next, price }: { m: Moment; next: () => void; price: number }) {
  const d = m.data as Record<string, number & string>;
  return (
    <div className="moment" onClick={next} role="dialog" aria-label="Celebration">
      <div className="inner">
        <div className="phoenix-fly"><Phoenix size={120} onDark /></div>
        {m.kind === 'close' && (Number(d.over) === 0 ? (
          <>
            <h1>Yesterday: within allowance</h1>
            <p>{half(Number(d.smoked))} of {half(Number(d.allowance))} · {inr(Math.max(0, Number(d.under)) * price)} not burned</p>
            <div className="bignum">+<Count to={Number(d.xp)} /> XP</div><p>Streak +1 🔥</p>
          </>
        ) : (
          <>
            <h1>Yesterday went over</h1>
            <p>{half(Number(d.smoked))} of {half(Number(d.allowance))}. The extra {half(Number(d.over))} comes back off over the next 7 days.</p>
            <div className="bignum">{Number(d.xp)} XP</div><p>Streak resets. New day, clean slate.</p>
          </>
        ))}
        {m.kind === 'level' && <><p>Level up</p><h1 style={{ fontSize: 48 }}>{String(d.name)}</h1><p>Your phoenix grows.</p></>}
        {m.kind === 'badge' && <><div style={{ fontSize: 72 }}>{BADGES[String(d.badge)]?.icon}</div><h1>{BADGES[String(d.badge)]?.label}</h1><p>{BADGES[String(d.badge)]?.how}</p></>}
        <button className="btn fire block" style={{ marginTop: 22 }} onClick={next}>Continue</button>
      </div>
    </div>
  );
}

function Splash() {
  return <div className="landing"><div className="phoenix-fly"><Phoenix size={96} /></div></div>;
}

function ErrorView({ msg, retry }: { msg: string; retry: () => void }) {
  return (
    <div className="landing"><div>
      <Phoenix size={72} /><h1 style={{ fontSize: 28 }}>Something went wrong</h1><p>{msg}</p>
      <button className="btn fire" onClick={retry}>Try again</button>
      <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={() => sb.auth.signOut().then(() => location.reload())}>Sign out</button></div>
    </div></div>
  );
}

function Landing() {
  const [busy, setBusy] = useState(false);
  const joining = !!store.get('bo_join');
  async function google() {
    setBusy(true);
    const j = store.get('bo_join');
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + import.meta.env.BASE_URL + (j ? `?join=${encodeURIComponent(j)}${store.get('bo_by') ? `&by=${encodeURIComponent(store.get('bo_by')!)}` : ''}` : '') } });
    if (error) { setBusy(false); alertLike(error.message); }
  }
  return (
    <div className="landing">
      <div style={{ maxWidth: 380, width: '100%' }}>
        <div style={{ display: 'grid', placeItems: 'center' }}><AppIcon size={104} /></div>
        <h1>Butt Out</h1>
        <p>Smoke less. Start new things.<br />With your squad.</p>
        {joining && <div className="banner small" style={{ textAlign: 'left' }}>You’ve been invited to a squad. Sign in to join.</div>}
        <button className="btn dark block" onClick={google} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
          {busy ? 'Opening Google…' : 'Continue with Google'}
        </button>
        <a className="btn ghost block" style={{ marginTop: 10 }} href={`${import.meta.env.BASE_URL}?demo`}>Look around first (demo)</a>
        <p className="small" style={{ marginTop: 18 }}><a href={`${import.meta.env.BASE_URL}privacy.html`} style={{ color: 'var(--ink2)' }}>Privacy policy</a></p>
      </div>
    </div>
  );
}
function alertLike(msg: string) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 4000); }

function Join({ gate, onDone }: { gate: Gate; onDone: () => Promise<void> }) {
  const code = store.get('bo_join');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(() => randomAvatar());
  const [base, setBase] = useState(10);
  const [price, setPrice] = useState('28');
  const [quitBy, setQuitBy] = useState(() => addDays(gate.today, 90));
  const [habit, setHabit] = useState<'cig' | 'vape'>('cig');
  const [vPrice, setVPrice] = useState('900');
  const [vDays, setVDays] = useState(4);
  const [vLevel, setVLevel] = useState(100);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vape = habit === 'vape';
  // Vape unit = 1% of a disposable: per day = 100 ÷ days it lasts; price per unit = vape price ÷ 100.
  const p = vape ? (Number(vPrice) || 0) / 100 : Number(price) || 0;
  const dayAmt = vape ? Math.round((100 / vDays) * 2) / 2 : base;
  const pool = dayAmt * p * 365;
  const [approved, setApproved] = useState(false);
  const blocked = gate.has_members && !code && !approved;

  async function join() {
    setBusy(true); setError(null);
    try {
      await live.call('bo_join', { p_name: name.trim(), p_avatar: avatar, p_baseline: dayAmt, p_price: p, p_code: code });
      if (vape) await live.call('bo_vape_setup', { p_level: vLevel });
      if (quitBy && quitBy > gate.today) await live.call('bo_set_quit_date', { p_date: quitBy }).catch(() => undefined);
      await onDone();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  if (blocked) return <AskToJoin onApproved={() => setApproved(true)} />;

  return (
    <div className="app" style={{ paddingBottom: 40 }}>
      <header className="top"><div><h1>{gate.has_members ? 'Join the squad' : 'Start your squad'}</h1>
        <div className="sub">{gate.has_members ? 'Set your starting point' : 'You’re first, so you’ll be the admin'}</div></div><Phoenix size={44} /></header>
      <section className="card">
        <label className="field"><span>Your name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tanmay" maxLength={40} autoFocus /></label>
        <div className="field"><span>Pick your face</span><AvatarPicker value={avatar} onPick={setAvatar} /></div>
      </section>
      <section className="card">
        <div className="field"><span>What are you quitting?</span>
          <div className="seg" role="tablist" style={{ margin: 0 }}>
            <button role="tab" aria-selected={!vape} className={!vape ? 'on' : ''} onClick={() => setHabit('cig')}>🚬 Cigarettes</button>
            <button role="tab" aria-selected={vape} className={vape ? 'on' : ''} onClick={() => setHabit('vape')}>💨 Disposable vape</button>
          </div>
          <div className="small muted" style={{ margin: '6px 4px 0' }}>{vape ? 'No tapping all day: you check in once a day with how much is left.' : 'Smoke and vape both? Pick the one you do more.'}</div>
        </div>
        {vape ? (
          <>
            <label className="field"><span>Price of one vape (₹)</span><input inputMode="decimal" value={vPrice} onChange={(e) => setVPrice(e.target.value.replace(/[^0-9.]/g, ''))} /></label>
            <div className="field"><span>How many days does one last you, honestly?</span>
              <div className="stepper"><button onClick={() => setVDays((d) => Math.max(0.5, d - 0.5))} aria-label="Fewer days">−</button><b>{vDays}</b>
                <button onClick={() => setVDays((d) => Math.min(60, d + 0.5))} aria-label="More days">+</button></div></div>
            <div className="field"><span>How much is left on the one you’re using now?</span><LevelPicker value={vLevel} onChange={setVLevel} /></div>
          </>
        ) : (
          <>
        <div className="field"><span>How many a day, honestly, right now?</span>
          <div className="stepper"><button onClick={() => setBase((b) => Math.max(0.5, b - 0.5))} aria-label="Less">−</button><b>{half(base)}</b>
            <button onClick={() => setBase((b) => Math.min(100, b + 0.5))} aria-label="More">+</button></div></div>
        <label className="field"><span>Price of one (₹), locked for the year</span><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} /></label>
          </>
        )}
        <div className="banner">
          <div className="small muted">{vape ? 'Your yearly vape pool' : 'Your yearly cig pool'}</div>
          <div style={{ fontSize: 30, fontWeight: 800 }}>{inr(pool)}</div>
          <div className="small">{vape ? `${inr(Number(vPrice) || 0)} every ${vDays} day${vDays === 1 ? '' : 's'} × 365 (${dayAmt}% of a vape a day)` : `${half(base)} × ${inr(p)} × 365`}. Every rupee you move into a new hobby lowers your daily allowance.</div>
        </div>
      </section>
      <section className="card">
        <label className="field"><span>🎯 Quit by (your target day for zero)</span><input type="date" value={quitBy} min={addDays(gate.today, 1)} max={addDays(gate.today, 730)} onChange={(e) => setQuitBy(e.target.value)} /></label>
        <div className="chips" style={{ marginBottom: 8 }}>
          {[30, 60, 90, 180].map((n) => <button key={n} className={'chip' + (quitBy === addDays(gate.today, n) ? ' on' : '')} onClick={() => setQuitBy(addDays(gate.today, n))}>{n} days</button>)}
          <button className={'chip' + (!quitBy ? ' on' : '')} onClick={() => setQuitBy('')}>Decide later</button>
        </div>
        <div className="small muted">Your home screen tracks how far along you are and whether you’re on pace. The squad sees it. Pulling it in later is free; pushing it back costs XP.</div>
      </section>
      {error && <div className="banner" style={{ color: 'var(--bad)' }}>{error}</div>}
      <button className="btn fire block" disabled={busy || !name.trim() || !(p > 0)} onClick={join}>{busy ? 'Setting up…' : 'Start'}</button>
    </div>
  );
}

// No invite code (or it got lost on the way): ask the admin, or paste a link.
function AskToJoin({ onApproved }: { onApproved: () => void }) {
  const [st, setSt] = useState<{ status: string; name?: string } | null>(null);
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const check = useCallback(async () => {
    try { const r = await live.call<{ status: string; name?: string }>('bo_join_status'); setSt(r); if (r.status === 'approved') onApproved(); } catch { setSt({ status: 'none' }); }
  }, [onApproved]);
  useEffect(() => { void check(); }, [check]);
  useEffect(() => { if (st?.status !== 'pending') return; const t = setInterval(check, 8000); return () => clearInterval(t); }, [st, check]);
  function useLink() {
    const by = /[?&]by=([^&\s]+)/.exec(link.trim()); if (by) store.set('bo_by', decodeURIComponent(by[1]));
    const m = /[?&]join=([^&\s]+)/.exec(link.trim()) ?? /^([A-Za-z0-9_-]{4,})$/.exec(link.trim());
    if (!m) { setErr('That doesn’t look like an invite link.'); return; }
    store.set('bo_join', decodeURIComponent(m[1])); location.href = import.meta.env.BASE_URL;
  }
  return (
    <div className="landing"><div style={{ maxWidth: 380, width: '100%', textAlign: 'left' }}>
      <div style={{ display: 'grid', placeItems: 'center' }}><AppIcon size={80} /></div>
      {st?.status === 'pending' ? (
        <>
          <h1 style={{ fontSize: 28, textAlign: 'center' }}>Request sent</h1>
          <p style={{ textAlign: 'center' }}>The squad admin got a notification. This page moves on by itself as soon as they approve.</p>
          <div className="banner small" style={{ textAlign: 'center' }}>⏳ Waiting for approval…</div>
        </>
      ) : (
        <>
          <h1 style={{ fontSize: 28, textAlign: 'center' }}>Join the squad</h1>
          {st?.status === 'declined' && <div className="banner small">Your last request was declined. You can ask again.</div>}
          <label className="field"><span>Your name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="So they know it’s you" maxLength={40} /></label>
          <button className="btn fire block" disabled={busy || !name.trim()} onClick={async () => {
            setBusy(true); setErr(null);
            try { const r = await live.call<string>('bo_request_join', { p_name: name.trim(), p_by: store.get('bo_by') || null }); void fetch(`${FN}/push-send`, { method: 'POST' }).catch(() => undefined); if (r === 'approved') onApproved(); else setSt({ status: 'pending' }); }
            catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
          }}>{busy ? 'Sending…' : 'Ask to join'}</button>
          <div className="small muted" style={{ margin: '18px 0 6px' }}>Have an invite link? Paste it here.</div>
          <div className="row" style={{ gap: 8 }}><input className="grow" style={{ height: 44, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--card)', padding: '0 12px' }} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…?join=…" />
            <button className="btn" onClick={useLink}>Use</button></div>
        </>
      )}
      {err && <div className="banner small" style={{ color: 'var(--bad)', marginTop: 10 }}>{err}</div>}
      <button className="btn ghost block" style={{ marginTop: 18 }} onClick={() => sb.auth.signOut().then(() => location.reload())}>Use a different Google account</button>
    </div></div>
  );
}
