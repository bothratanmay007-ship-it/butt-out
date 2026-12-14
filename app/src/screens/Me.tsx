import { useEffect, useState } from 'react';
import { useApp } from '../ctx';
import { Sheet, Av, AvatarPicker } from '../ui';
import { QuitSheet } from './Stats';
import { IosSetup, AndroidSetup, CalendarSetup } from './Setup';
import { BADGES, XP_REASONS, inr, half, level, LEVELS, timeAgo, dateOnly, setSound, isVape, pct, amount, unitDay } from '../lib';
import { FN, sb } from '../api';

function b64ToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export default function Me() {
  const { s, act, api, toast, startTour, an, setTab } = useApp();
  const [quitEdit, setQuitEdit] = useState(false);
  const [tokens, setTokens] = useState<{ quicklog: string; calendar: string } | null>(null);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(s.me.name);
  const [avatar, setAvatar] = useState(s.me.avatar);
  const [price, setPrice] = useState(String(s.year.price));
  const [baseline, setBaseline] = useState(Number(s.year.baseline));
  const [guide, setGuide] = useState<null | 'ios' | 'android' | 'cal'>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveText, setLeaveText] = useState('');
  const [pushState, setPushState] = useState<string>(() => ('Notification' in window ? Notification.permission : 'unsupported'));
  const lv = level(s.xp);
  const [theme, setThemeState] = useState<string>(() => { try { return localStorage.getItem('bo_theme') || 'dark'; } catch { return 'dark'; } });
  function setTheme(t: string) {
    setThemeState(t);
    try { localStorage.setItem('bo_theme', t); } catch { /* private mode */ }
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  }
  const me = s.members.find((m) => m.id === s.me.id);

  useEffect(() => {
    if (api.demo) { setTokens({ quicklog: 'your-private-token', calendar: 'your-private-token' }); return; }
    void api.call<{ quicklog: string; calendar: string }>('bo_my_tokens').then((t) => t && setTokens(t)).catch(() => undefined);
  }, [api]);

  const calHttps = `${FN}/cal-feed?t=${tokens?.calendar ?? '…'}`;
  const calWebcal = calHttps.replace(/^https:/, 'webcal:');
  const invite = `${location.origin}${import.meta.env.BASE_URL}?join=${s.invite_code}&by=${s.me.id}`;

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); toast(`${what} copied`); } catch { toast('Copy failed: long-press to select'); }
  }

  async function enablePush() {
    if (api.demo) { toast('Not in the demo'); return; }
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        toast('On iPhone: add BO to your Home Screen first, then open it from there'); return;
      }
      const perm = await Notification.requestPermission();
      setPushState(perm);
      if (perm !== 'granted') return;
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await (await fetch(`${FN}/push-send`)).json();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
      const j = sub.toJSON();
      await act('bo_save_push', { p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth }, 'Notifications on');
    } catch (e) { toast('Couldn’t turn on notifications: ' + (e as Error).message); }
  }

  return (
    <>
      <header className="top"><div><h1>Me</h1><div className="sub">Year {s.year.year_no} · day {s.year.day_no} of 365</div></div></header>

      <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setEdit(true)}>
        <div className="avatar" style={{ width: 60, height: 60, fontSize: 34 }}><Av v={s.me.avatar} size={60} /></div>
        <div className="grow"><div style={{ fontWeight: 750, fontSize: 20 }}>{s.me.name}</div>
          <div className="small muted">{lv.name} · {s.xp.toLocaleString('en-IN')} XP · {me?.streak ?? 0}🔥 streak</div></div>
        <span className="muted">Edit</span>
      </button>

      <section className="card row">
        <div className="grow"><div style={{ fontWeight: 700 }}>🎯 Quit date</div>
          <div className="small muted">{an?.quit ? `${dateOnly(an.quit.date)} ${an.quit.date.slice(0, 4)} · ${an.quit.daysLeft} days left` : 'Not set yet'}</div></div>
        <button className="btn sm" onClick={() => setTab('stats')}>Trends</button>
        <button className="btn sm fire" onClick={() => setQuitEdit(true)}>{an?.quit ? 'Change' : 'Set'}</button>
      </section>
      {quitEdit && <QuitSheet onClose={() => setQuitEdit(false)} />}

      <section className="card">
        <h2>Your year</h2>
        <div className="grid2">
          <div className="stat" style={{ background: 'var(--card2)' }}><div className="v">{amount(s, s.year.baseline)}</div><div className="k">start, {unitDay(s)}{s.year.price_editable ? ' · editable' : ' · locked'}</div></div>
          <div className="stat" style={{ background: 'var(--card2)' }}><div className="v">{inr(isVape(s) ? s.year.price * 100 : s.year.price)}</div><div className="k">{isVape(s) ? 'price of one vape' : 'price per cig'}{s.year.price_editable ? ' · editable' : ' · locked'}</div></div>
          <div className="stat" style={{ background: 'var(--card2)' }}><div className="v">{me?.cut_pct == null ? '–' : `${me.cut_pct}%`}</div><div className="k">cut, last 7 days</div></div>
          <div className="stat" style={{ background: 'var(--card2)' }}><div className="v">{inr(s.not_burned)}</div><div className="k">not burned</div></div>
        </div>
        <div className="small muted" style={{ marginTop: 10 }}>{dateOnly(s.year.start_date)} {s.year.start_date.slice(0, 4)} → {dateOnly(s.year.end_date)} {s.year.end_date.slice(0, 4)}. Next year starts from your allowance after hobby cuts.</div>
      </section>

      <section className="card" data-tour="setup">
        <h2>Quick log</h2>
        <p className="small muted" style={{ marginTop: -4 }}>{isVape(s) ? 'You’re in vape mode: one check-in a day on Today does the logging, so you don’t need this. It’s here if you also want a quick tap.' : 'Log without opening the app. It shows up as a water tracker, so anyone glancing at your phone sees “Water”.'}</p>
        <div className="grid2">
          <button className="btn" onClick={() => setGuide('ios')}>iPhone setup</button>
          <button className="btn" onClick={() => setGuide('android')}>Android setup</button>
        </div>
      </section>

      <section className="card" data-tour="calendar">
        <h2>Calendar</h2>
        <p className="small muted" style={{ marginTop: -4 }}>Plans you say yes to appear in your calendar on their own. Google: sign in once. iPhone: one tap.</p>
        <div className="grid2">
          <button className="btn" onClick={() => setGuide('cal')}>Google Calendar</button>
          <a className="btn" href={calWebcal}>Apple Calendar</a>
        </div>
      </section>

      <section className="card tight">
        <div className="list">
          <div><div className="grow"><div className="t">Notifications</div><div className="s">Invites, accepts, settle-up only</div></div>
            {pushState === 'granted' ? <span className="pill good">On</span> : <button className="btn sm fire" onClick={enablePush}>Turn on</button>}</div>
          <div style={{ flexWrap: 'wrap' }}><div className="grow"><div className="t">Appearance</div><div className="s">This phone only</div></div>
            <div className="seg" style={{ margin: 0, width: 200 }}>
              {['dark', 'light', 'auto'].map((t) => <button key={t} className={theme === t ? 'on' : ''} onClick={() => setTheme(t)}>{t === 'auto' ? 'Auto' : t[0].toUpperCase() + t.slice(1)}</button>)}
            </div></div>
          <div><div className="grow"><div className="t">Sounds</div><div className="s">Coins, level-ups, fanfare</div></div>
            <button className={'btn sm' + (s.me.sound ? ' fire' : '')} onClick={() => { setSound(!s.me.sound); void act('bo_update_profile', { p_name: null, p_avatar: null, p_sound: !s.me.sound, p_goal_name: s.me.goal_name, p_goal_amount: s.me.goal_amount }); }}>{s.me.sound ? 'On' : 'Off'}</button></div>
          <div><div className="grow"><div className="t">Invite link</div><div className="s">Anyone with it can join the squad</div></div>
            <button className="btn sm" onClick={() => copy(invite, 'Invite link')}>Copy</button></div>
          {s.me.is_admin && <div><div className="grow"><div className="t">Reset invite link</div><div className="s">Old links stop working</div></div>
            <button className="btn sm" onClick={() => act('bo_new_invite_code', {}, 'New invite link made')}>Reset</button></div>}
          <div><div className="grow"><div className="t">Replay the tour</div><div className="s">The walkthrough from your first login</div></div>
            <button className="btn sm" onClick={startTour}>Start</button></div>
          {!api.demo && <div><div className="grow"><div className="t">Reset quick-log and calendar links</div><div className="s">If your phone is lost; set up again after</div></div>
            <button className="btn sm" onClick={async () => { const t = await act<{ quicklog: string; calendar: string }>('bo_reset_tokens', {}, 'Links reset'); if (t && typeof t === 'object') setTokens(t); }}>Reset</button></div>}
        </div>
      </section>

      <div className="section-title">Badges</div>
      <section className="card">
        <div className="badge-grid">
          {Object.entries(BADGES).map(([k, b]) => (
            <div key={k} className={'badge' + (me?.badges.includes(k) ? '' : ' locked')} title={b.how}>
              <span className="i">{b.icon}</span>{b.label}<div className="muted" style={{ fontWeight: 500, fontSize: 11, marginTop: 2 }}>{b.how}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="section-title">Levels</div>
      <section className="card">
        {LEVELS.map((l, i) => (
          <div key={l.name} className="row between" style={{ padding: '6px 0', opacity: i <= lv.index ? 1 : 0.45 }}>
            <b>{i <= lv.index ? '🔥' : '·'} {l.name}</b><span className="muted small">{l.at.toLocaleString('en-IN')} XP</span>
          </div>
        ))}
      </section>

      <div className="section-title">Recent XP</div>
      <section className="card tight"><div className="list">
        {s.xp_log.length === 0 && <div className="muted small">XP lands at midnight when your day closes.</div>}
        {s.xp_log.map((x, i) => (
          <div key={i}><div className="grow">{XP_REASONS[x.reason] ?? x.reason}</div><span className="small muted">{timeAgo(x.at)}</span>
            <b style={{ color: x.amount < 0 ? 'var(--bad)' : 'var(--good)' }}>{x.amount > 0 ? '+' : ''}{x.amount}</b></div>
        ))}
      </div></section>

      {!api.demo && <button className="btn block" style={{ marginTop: 8 }} onClick={() => sb.auth.signOut().then(() => location.reload())}>Sign out</button>}
      {!api.demo && <button className="btn ghost block" style={{ marginTop: 8, color: 'var(--bad)' }} onClick={() => setLeaving(true)}>Leave the squad</button>}

      {leaving && (
        <Sheet title="Leave the squad?" onClose={() => { setLeaving(false); setLeaveText(''); }}>
          <p className="small">This deletes your logs, XP, badges, hobbies, plans you host and your balances with friends. It can’t be undone. Settle up first if anyone owes you.</p>
          <label className="field"><span>Type LEAVE to confirm</span><input value={leaveText} onChange={(e) => setLeaveText(e.target.value)} autoCapitalize="characters" /></label>
          <button className="btn danger block" disabled={leaveText.trim().toUpperCase() !== 'LEAVE'} onClick={async () => {
            const ok = await act('bo_leave_squad');
            if (ok !== undefined) { await sb.auth.signOut(); location.reload(); }
          }}>Leave and delete my data</button>
        </Sheet>
      )}

      {edit && (
        <Sheet title="Edit profile" onClose={() => setEdit(false)}>
          <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
          <div className="field"><span>Avatar</span><AvatarPicker value={avatar} onPick={setAvatar} taken={s.members.filter((m) => m.id !== s.me.id).map((m) => m.avatar)} /></div>
          {s.year.price_editable && (
            <div className="card" style={{ background: 'var(--card2)' }}>
              <div className="small muted" style={{ marginBottom: 10 }}>You can correct these for the first 3 days of your year (day {s.year.day_no} of 3). After that they’re locked. Changes apply from today, and the squad sees them.</div>
              {isVape(s) ? (
                <div className="field"><span>One vape lasts you (days)</span>
                  <div className="stepper"><button onClick={() => setBaseline((b) => Math.min(1000, Math.round(100 / Math.max(0.5, 100 / b - 0.5) * 2) / 2))} aria-label="Fewer days">−</button><b>{(Math.round(100 / baseline * 2) / 2)}</b>
                    <button onClick={() => setBaseline((b) => Math.max(0.5, Math.round(100 / (100 / b + 0.5) * 2) / 2))} aria-label="More days">+</button></div>
                  <div className="small muted" style={{ marginTop: 6 }}>= {pct(baseline)} of a vape a day</div></div>
              ) : (
                <div className="field"><span>Cigs a day when you started</span>
                  <div className="stepper"><button onClick={() => setBaseline((b) => Math.max(0.5, b - 0.5))} aria-label="Less">−</button><b>{half(baseline)}</b>
                    <button onClick={() => setBaseline((b) => Math.min(100, b + 0.5))} aria-label="More">+</button></div></div>
              )}
              <label className="field" style={{ marginBottom: 0 }}><span>{isVape(s) ? 'Price of one vape (₹)' : 'Price per cig (₹)'}</span>
                <input inputMode="decimal" value={isVape(s) ? String(Math.round(Number(price) * 100)) : price} onChange={(e) => { const v = e.target.value.replace(/[^0-9.]/g, ''); setPrice(isVape(s) ? String(Number(v) / 100) : v); }} /></label>
            </div>
          )}
          <button className="btn fire block" onClick={async () => {
            const ok = await act('bo_update_profile', { p_name: name, p_avatar: avatar, p_sound: null, p_goal_name: s.me.goal_name, p_goal_amount: s.me.goal_amount });
            if (ok !== undefined && s.year.price_editable && Number(price) !== Number(s.year.price)) await act('bo_set_price', { p_price: Number(price) });
            if (ok !== undefined && s.year.price_editable && baseline !== Number(s.year.baseline)) await act('bo_set_baseline', { p_baseline: baseline });
            if (ok !== undefined) { setEdit(false); toast('Saved'); }
          }}>Save</button>
        </Sheet>
      )}

      {guide === 'ios' && <IosSetup onClose={() => setGuide(null)} />}
      {guide === 'android' && <AndroidSetup onClose={() => setGuide(null)} />}
      {guide === 'cal' && <CalendarSetup start="google" onClose={() => setGuide(null)} />}
    </>
  );
}
