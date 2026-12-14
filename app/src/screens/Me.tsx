import { useEffect, useState } from 'react';
import { useApp } from '../ctx';
import { Sheet, Av, AvatarPicker } from '../ui';
import { QuitSheet } from './Stats';
import { BADGES, XP_REASONS, inr, half, level, LEVELS, timeAgo, dateOnly, setSound } from '../lib';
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

  const qUrl = (q: string) => `${FN}/quick-log?t=${tokens?.quicklog ?? '…'}&q=${q}`;
  const calHttps = `${FN}/cal-feed?t=${tokens?.calendar ?? '…'}`;
  const calWebcal = calHttps.replace(/^https:/, 'webcal:');
  const invite = `${location.origin}${import.meta.env.BASE_URL}?join=${s.invite_code}`;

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
          <div className="stat" style={{ background: 'var(--card2)' }}><div className="v">{half(s.year.baseline)}</div><div className="k">start, cigs a day</div></div>
          <div className="stat" style={{ background: 'var(--card2)' }}><div className="v">{inr(s.year.price)}</div><div className="k">price per cig{s.year.price_editable ? ' · editable' : ' · locked'}</div></div>
          <div className="stat" style={{ background: 'var(--card2)' }}><div className="v">{me?.cut_pct == null ? '–' : `${me.cut_pct}%`}</div><div className="k">cut, last 7 days</div></div>
          <div className="stat" style={{ background: 'var(--card2)' }}><div className="v">{inr(s.not_burned)}</div><div className="k">not burned</div></div>
        </div>
        <div className="small muted" style={{ marginTop: 10 }}>{dateOnly(s.year.start_date)} {s.year.start_date.slice(0, 4)} → {dateOnly(s.year.end_date)} {s.year.end_date.slice(0, 4)}. Next year starts from your allowance after hobby cuts.</div>
      </section>

      <section className="card" data-tour="setup">
        <h2>Quick log</h2>
        <p className="small muted" style={{ marginTop: -4 }}>Log without opening the app. It shows up as a water tracker, so anyone glancing at your phone sees “Water”.</p>
        <div className="grid2">
          <button className="btn" onClick={() => setGuide('ios')}>iPhone setup</button>
          <button className="btn" onClick={() => setGuide('android')}>Android setup</button>
        </div>
      </section>

      <section className="card">
        <h2>Calendar</h2>
        <p className="small muted" style={{ marginTop: -4 }}>Plans you say yes to appear in your calendar on their own, under a calendar called “Plans”.</p>
        <div className="grid2">
          <a className="btn" href={calWebcal}>Subscribe (iPhone)</a>
          <button className="btn" onClick={() => setGuide('cal')}>Google Calendar</button>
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
          {s.year.price_editable && <label className="field"><span>Price per cig (₹), editable for the first 3 days of your year</span>
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} /></label>}
          <button className="btn fire block" onClick={async () => {
            const ok = await act('bo_update_profile', { p_name: name, p_avatar: avatar, p_sound: null, p_goal_name: s.me.goal_name, p_goal_amount: s.me.goal_amount });
            if (ok !== undefined && s.year.price_editable && Number(price) !== Number(s.year.price)) await act('bo_set_price', { p_price: Number(price) });
            if (ok !== undefined) { setEdit(false); toast('Saved'); }
          }}>Save</button>
        </Sheet>
      )}

      {guide === 'ios' && (
        <Sheet title="iPhone quick log" onClose={() => setGuide(null)}>
          <ol className="small" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
            <li>Open the <b>Shortcuts</b> app → <b>+</b> → name it <b>Water</b>.</li>
            <li>Add the action <b>Choose from Menu</b>. Name the two options <b>1 glass</b> and <b>½ glass</b>.</li>
            <li>Under <b>1 glass</b>, add <b>Get Contents of URL</b> and paste link 1 below. Under <b>½ glass</b>, do the same with link 2.</li>
            <li>After the menu, add <b>Show Notification</b> with the text <b>💧 Logged</b>.</li>
            <li>Back Tap: <b>Settings → Accessibility → Touch → Back Tap → Double Tap → Water</b>. Also works from the Action Button, Control Center, or “Hey Siri, Water”.</li>
          </ol>
          <div className="field"><span>Link 1 (1 glass)</span><div className="code">{qUrl('1')}</div></div>
          <button className="btn block" style={{ marginBottom: 12 }} onClick={() => copy(qUrl('1'), 'Link 1')}>Copy link 1</button>
          <div className="field"><span>Link 2 (½ glass)</span><div className="code">{qUrl('0.5')}</div></div>
          <button className="btn block" onClick={() => copy(qUrl('0.5'), 'Link 2')}>Copy link 2</button>
          <p className="small muted">These links are private to you. If someone else gets them, reset them below.</p>
        </Sheet>
      )}
      {guide === 'android' && (
        <Sheet title="Android quick log" onClose={() => setGuide(null)}>
          <ol className="small" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
            <li>Open this app in <b>Chrome</b> → menu <b>⋮</b> → <b>Add to Home screen</b> / <b>Install app</b>.</li>
            <li>Long-press the <b>BO</b> icon → you’ll see <b>1 glass</b> and <b>½ glass</b>. Tap one to log.</li>
            <li>Drag either onto your home screen for one-tap logging.</li>
          </ol>
        </Sheet>
      )}
      {guide === 'cal' && (
        <Sheet title="Google Calendar" onClose={() => setGuide(null)}>
          <ol className="small" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
            <li>Copy the link below.</li>
            <li>On a computer, open <b>calendar.google.com</b> → <b>Other calendars +</b> → <b>From URL</b> → paste → <b>Add calendar</b>. (The phone app can’t add feeds.)</li>
            <li>Google refreshes feeds slowly, sometimes hours. Each plan also has an <b>Add to calendar</b> button for instant adding.</li>
          </ol>
          <div className="code" style={{ marginBottom: 12 }}>{calHttps}</div>
          <button className="btn block" onClick={() => copy(calHttps, 'Calendar link')}>Copy link</button>
        </Sheet>
      )}
    </>
  );
}
