import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../ctx';
import { Sheet } from '../ui';
import { FN, gcalDisconnect, gcalSync } from '../api';
import { timeAgo } from '../lib';

// Prompt for iOS 27's "Describe a Shortcut" (Apple Intelligence builds it).
export const shortcutPrompt = (l1: string, l2: string) => `Create a shortcut named "Water" with a blue water drop icon.

When it runs, show a menu titled "Water" with exactly two options: "1 glass" and "½ glass".

If I choose "1 glass", get the contents of this URL with a GET request:
${l1}

If I choose "½ glass", get the contents of this URL with a GET request:
${l2}

After the menu, show a notification that says "💧 Logged".

Use the URLs exactly as written. Don't add any other actions, don't ask me anything while it runs, and don't use an AI model inside the shortcut.`;

type Step = { title: string; body: ReactNode; mock?: ReactNode };
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global { interface Window { __bip?: BIP | null } }

const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

function Stepper({ steps, onDone }: { steps: Step[]; onDone: () => void }) {
  const [i, setI] = useState(0);
  const st = steps[i];
  return (
    <div className="stepper-guide">
      <div className="sg-dots" aria-label={`Step ${i + 1} of ${steps.length}`}>
        {steps.map((_, k) => <button key={k} className={k === i ? 'on' : k < i ? 'done' : ''} onClick={() => setI(k)} aria-label={`Step ${k + 1}`} />)}
      </div>
      <div className="sg-n">Step {i + 1} of {steps.length}</div>
      <h3 className="sg-title">{st.title}</h3>
      <div className="sg-body">{st.body}</div>
      {st.mock && <div className="mock">{st.mock}</div>}
      <div className="grid2" style={{ marginTop: 16 }}>
        <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
        {i < steps.length - 1 ? <button className="btn fire" onClick={() => setI(i + 1)}>Next</button> : <button className="btn fire" onClick={onDone}>Done</button>}
      </div>
    </div>
  );
}

// Pieces that look like the Shortcuts editor, so people know what they should see.
const A = ({ ic, color, children }: { ic: string; color: string; children: ReactNode }) => (
  <div className="sc-act"><span className="sc-ic" style={{ background: color }}>{ic}</span><div className="grow">{children}</div></div>
);

function useTokens() {
  const { api } = useApp();
  const [tokens, setTokens] = useState<{ quicklog: string; calendar: string } | null>(null);
  useEffect(() => {
    if (api.demo) { setTokens({ quicklog: 'your-private-code', calendar: 'your-private-code' }); return; }
    void api.call<{ quicklog: string; calendar: string }>('bo_my_tokens').then((t) => t && setTokens(t)).catch(() => undefined);
  }, [api]);
  return tokens;
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const { toast } = useApp();
  return (
    <div className="copyrow">
      <div className="grow"><div className="small muted">{label}</div><div className="code">{value}</div></div>
      <button className="btn sm fire" onClick={async () => { try { await navigator.clipboard.writeText(value); toast(`${label} copied`); } catch { toast('Copy failed: long-press the text to select it'); } }}>Copy</button>
    </div>
  );
}

function TestButton({ token }: { token: string | undefined }) {
  const { api } = useApp();
  const [res, setRes] = useState<string | null>(null);
  return (
    <>
      <button className="btn block" onClick={async () => {
        if (api.demo || !token) { setRes('✅ Connected. Nothing was logged. (demo)'); return; }
        setRes('Checking…');
        try { const r = await fetch(`${FN}/quick-log?t=${token}&q=test`); const j = await r.json(); setRes(j.text ?? (r.ok ? '✅ Connected' : 'Something’s off')); }
        catch { setRes('No connection. Try again.'); }
      }}>Check my code works</button>
      {res && <div className="banner small" style={{ marginTop: 8 }}>{res}</div>}
    </>
  );
}

export function IosSetup({ onClose }: { onClose: () => void }) {
  const t = useTokens();
  const link = (q: string) => `${FN}/quick-log?t=${t?.quicklog ?? '…'}&q=${q}`;

  const backTap: Step = {
    title: 'Set it to a triple-tap on the back',
    body: <>
      <p>Open <b>Settings</b> → <b>Accessibility</b> → <b>Touch</b> → <b>Back Tap</b> → <b>Triple Tap</b>, scroll to <b>Shortcuts</b> and pick <b>Water</b>. Leave Double Tap on <b>None</b> so a light knock doesn’t set it off.</p>
      <p className="small muted">Other ways to run it: the <b>Action Button</b> (iPhone 15 Pro and later: Settings → Action Button → Shortcut → Water), a <b>Control Center</b> button, a Home Screen widget, or say “<b>Hey Siri, Water</b>”.</p>
      <p className="small muted">Apple doesn’t let websites open Settings pages directly, so this one is by hand.</p>
    </>,
    mock: <div className="mock-list"><div>Back Tap</div><div>Double Tap <span>None ›</span></div><div className="on">Triple Tap <span>Water ›</span></div></div>,
  };
  const test: Step = {
    title: 'Test it',
    body: <>
      <p>First check your code here. This logs nothing:</p>
      <TestButton token={t?.quicklog} />
      <p style={{ marginTop: 12 }}>Then triple-tap the back of your phone, pick <b>½ glass</b>, and you should see <b>💧 Logged</b>. Open BO and you’ll see it on Today; tap it there to remove the test.</p>
      <p className="small muted">The first run, iPhone asks “Allow Water to connect to supabase.co?” Tap <b>Always Allow</b> so it never asks again.</p>
    </>,
  };

  const aiSteps: Step[] = [
    { title: 'Copy your prompt', body: <>
      <p>This prompt already has your private links in it. You need iOS 27 on an iPhone with Apple Intelligence (iPhone 15 Pro or newer).</p>
      {t && <CopyRow label="Prompt" value={shortcutPrompt(link('1'), link('0.5'))} />}
    </> },
    { title: 'Paste it into Shortcuts', body: <>
      <p>Tap below. On “<b>What do you want your shortcut to do?</b>”, paste the prompt and send it.</p>
      <a className="btn fire block" href="shortcuts://create-shortcut">Open Shortcuts</a>
    </> },
    { title: 'Check what it built', body: <>
      <p>Apple Intelligence lists the steps. They should match this. If anything’s different, type a fix (for example “use the URLs exactly as I gave them”) and send.</p>
      <p className="small muted">Then tap <b>Done</b>. If the name or icon came out wrong, tap the name at the top → <b>Rename</b> to <b>Water</b>.</p>
    </>, mock: <><A ic="☰" color="#8e8e93">Choose from Menu: Water<div className="sc-opt">1 glass</div><div className="sc-opt">½ glass</div></A>
      <div className="sc-case">1 glass</div><A ic="↓" color="#0a84ff">Get contents of <b className="sc-tok">…quick-log…q=1</b></A>
      <div className="sc-case">½ glass</div><A ic="↓" color="#0a84ff">Get contents of <b className="sc-tok">…quick-log…q=0.5</b></A>
      <A ic="🔔" color="#ff3b30">Show notification <b className="sc-tok">💧 Logged</b></A></> },
    backTap, test,
  ];

  const buildSteps: Step[] = [
    { title: 'Start a new shortcut', body: <>
      <p>Tap below. It opens the Shortcuts app on a new, empty shortcut.</p>
      <a className="btn fire block" href="shortcuts://create-shortcut">Open Shortcuts</a>
      <p className="small muted" style={{ marginTop: 10 }}>Then tap the name at the top → <b>Rename</b> → type <b>Water</b>. Tap the icon to pick a 💧 drop and a blue colour, so it looks like a water tracker.</p>
    </>, mock: <div className="mock-title">💧 Water <span>⌄</span></div> },
    { title: 'Add a menu', body: <>
      <p>Tap <b>Search for apps and actions</b>, type <b>menu</b>, tap <b>Choose from Menu</b>.</p>
      <p>Rename the two options to <b>1 glass</b> and <b>½ glass</b> (tap each to edit).</p>
    </>, mock: <A ic="☰" color="#8e8e93">Choose from Menu with <i>Prompt</i><div className="sc-opt">1 glass</div><div className="sc-opt">½ glass</div></A> },
    { title: 'Link the first option', body: <>
      <p>Copy link 1, then under <b>1 glass</b> add the action <b>Get Contents of URL</b>, tap the blue <b>URL</b> and paste.</p>
      <CopyRow label="Link 1 (1 glass)" value={link('1')} />
    </>, mock: <><div className="sc-case">1 glass</div><A ic="↓" color="#0a84ff">Get contents of <b className="sc-tok">bo…q=1</b></A></> },
    { title: 'Link the second option', body: <>
      <p>Same again under <b>½ glass</b>, with link 2.</p>
      <CopyRow label="Link 2 (½ glass)" value={link('0.5')} />
      <p className="small muted">Tip: drag each “Get Contents of URL” into its option so it sits between the option name and the next one.</p>
    </>, mock: <><div className="sc-case">½ glass</div><A ic="↓" color="#0a84ff">Get contents of <b className="sc-tok">bo…q=0.5</b></A><div className="sc-case">End Menu</div></> },
    { title: 'Add the confirmation', body: <>
      <p>At the very bottom, after <b>End Menu</b>, add <b>Show Notification</b> and type <b>💧 Logged</b>. Tap <b>Done</b> in the top right.</p>
    </>, mock: <A ic="🔔" color="#ff3b30">Show notification <b className="sc-tok">💧 Logged</b></A> },
    backTap, test,
  ];

  const [manual, setManual] = useState(false);

  return (
    <Sheet title="iPhone quick log" onClose={onClose}>
      {!isIOS() && <div className="banner small">Do this on your iPhone. Open BO there, then Me → iPhone setup.</div>}
      {!manual ? (
        <>
          <p className="small muted">Triple-tap the back of your phone to log, without opening BO. It shows up as a water tracker. Apple Intelligence builds the shortcut for you from one prompt.</p>
          <Stepper key="ai" steps={aiSteps} onDone={onClose} />
          <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setManual(true)}>No Apple Intelligence? Build it by hand</button>
        </>
      ) : (
        <>
          <p className="small muted">For iPhones without Apple Intelligence. Seven short steps, about 2 minutes.</p>
          <Stepper key="manual" steps={buildSteps} onDone={onClose} />
          <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setManual(false)}>Use Apple Intelligence instead</button>
        </>
      )}
      {<p className="small muted" style={{ marginTop: 14 }}>Your code and links are private. If someone else gets them, reset them in Me → Reset links.</p>}
    </Sheet>
  );
}

export function AndroidSetup({ onClose }: { onClose: () => void }) {
  const [canInstall, setCanInstall] = useState(!!window.__bip);
  const [installed, setInstalled] = useState(isStandalone());
  useEffect(() => {
    const on = () => setCanInstall(!!window.__bip);
    const done = () => setInstalled(true);
    window.addEventListener('bo-bip', on); window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('bo-bip', on); window.removeEventListener('appinstalled', done); };
  }, []);
  const steps: Step[] = [
    { title: 'Install BO', body: installed ? <p>✅ BO is installed. You’re using the app version now.</p> : <>
      {canInstall
        ? <button className="btn fire block" onClick={async () => { const e = window.__bip; if (!e) return; await e.prompt(); const r = await e.userChoice; if (r.outcome === 'accepted') setInstalled(true); window.__bip = null; setCanInstall(false); }}>Install Butt Out</button>
        : <p>In <b>Chrome</b>, tap the menu <b>⋮</b> (top right) → <b>Install app</b> or <b>Add to Home screen</b> → <b>Install</b>.</p>}
      <p className="small muted" style={{ marginTop: 10 }}>The icon is called <b>Butt Out</b>.</p>
    </> },
    { title: 'Find the two quick buttons', body: <p>Long-press the <b>BO</b> icon on your Home screen. Two options pop up: <b>1 glass</b> and <b>½ glass</b>. Tapping one logs it straight away.</p>,
      mock: <div className="mock-list"><div className="on">💧 1 glass</div><div className="on">💧 ½ glass</div><div>App info</div></div> },
    { title: 'Put them on your Home screen', body: <p>While the menu is open, <b>drag</b> “½ glass” and “1 glass” onto your Home screen. Now logging is one tap and looks like a water app.</p> },
    { title: 'Optional: a gesture', body: <>
      <p><b>Pixel:</b> Settings → System → Gestures → <b>Quick Tap</b> → Open app → BO. Double-tap the back to open it.</p>
      <p><b>Samsung:</b> Settings → Advanced features → <b>Side button</b> → Double press → Open app → BO.</p>
    </> },
    { title: 'Test it', body: <p>Tap <b>½ glass</b>. BO opens and shows “Logged ½”. Tap <b>Undo</b> to remove the test.</p> },
  ];
  return <Sheet title="Android quick log" onClose={onClose}><Stepper steps={steps} onDone={onClose} /></Sheet>;
}

export function CalendarSetup({ onClose, start = 'pick' }: { onClose: () => void; start?: 'pick' | 'apple' | 'google' }) {
  const t = useTokens();
  const https = `${FN}/cal-feed?t=${t?.calendar ?? '…'}`;
  const webcal = https.replace(/^https:/, 'webcal:');
  const [which, setWhich] = useState<'pick' | 'apple' | 'google'>(start);
  const apple: Step[] = [
    { title: 'Subscribe', body: <><p>Tap below, then <b>Subscribe</b> → <b>Add</b>. A calendar called <b>Plans</b> appears.</p><a className="btn fire block" href={webcal}>Add to Apple Calendar</a></> },
    { title: 'Make it update quickly', body: <p>Settings → <b>Calendar</b> → <b>Accounts</b> → <b>Subscribed Calendars</b> → <b>Plans</b> → set <b>Auto-refresh</b> to every 15 minutes. Plans you accept then show up within minutes.</p> },
  ];
  return (
    <Sheet title={which === 'google' ? 'Google Calendar' : which === 'apple' ? 'Apple Calendar' : 'Calendar'} onClose={onClose}>
      {which === 'pick' && (
        <>
          <p className="small muted">Plans you say yes to land in your calendar on their own, under a calendar called <b>Plans</b>. Set it up once.</p>
          <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setWhich('apple')}><div className="grow"><b>Apple Calendar</b><div className="small muted">iPhone, iPad, Mac. Updates in minutes.</div></div><span className="muted">›</span></button>
          <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setWhich('google')}><div className="grow"><b>Google Calendar</b><div className="small muted">Sign in with Google once. Plans appear in seconds.</div></div><span className="muted">›</span></button>
        </>
      )}
      {which === 'apple' && <Stepper steps={apple} onDone={onClose} />}
      {which === 'google' && <GoogleConnect calLink={https} />}
    </Sheet>
  );
}

type GStatus = { connected: boolean; email?: string; last_sync?: string | null; last_error?: string | null };

// Google: sign in once on Google's page, come back connected. BO writes into a "BO Plans" calendar it creates.
export function GoogleConnect({ calLink }: { calLink: string }) {
  const { api, toast } = useApp();
  const [st, setSt] = useState<GStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState(false);
  const load = () => api.call<GStatus>('bo_gcal_status').then(setSt).catch(() => setSt({ connected: false }));
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function connect() {
    setBusy(true);
    try {
      const nonce = await api.call<string>('bo_gcal_start');
      location.href = `${FN}/gcal/start?s=${nonce}`;
    } catch (e) { toast((e as Error).message); setBusy(false); }
  }

  if (!st) return <div className="muted small">Checking…</div>;
  if (st.connected) return (
    <>
      <div className="banner">
        <div className="row"><span style={{ fontSize: 26 }}>✅</span><div className="grow"><b>Connected</b><div className="small muted">{st.email || 'Google account'}</div></div></div>
        <div className="small" style={{ marginTop: 8 }}>Plans you say yes to go into a calendar called <b>BO Plans</b>. Changes and cancellations update on their own.</div>
        <div className="small muted" style={{ marginTop: 6 }}>{st.last_error === 'reconnect' ? '⚠️ Google access was removed. Connect again below.' : st.last_error ? `⚠️ Last sync had a problem; it will retry.` : st.last_sync ? `Last synced ${timeAgo(st.last_sync)} ago` : 'First sync running…'}</div>
      </div>
      {st.last_error === 'reconnect'
        ? <button className="btn fire block" disabled={busy} onClick={connect}>Connect again</button>
        : <button className="btn block" onClick={() => { gcalSync(); toast('Syncing…'); setTimeout(load, 4000); }}>Sync now</button>}
      <button className="btn ghost block" style={{ marginTop: 8 }} onClick={async () => {
        if (!confirm('Disconnect Google Calendar? The “BO Plans” calendar will be removed from your Google account.')) return;
        try { await gcalDisconnect(); toast('Disconnected'); void load(); } catch (e) { toast((e as Error).message); }
      }}>Disconnect</button>
    </>
  );
  return (
    <>
      <div className="gc-hero">
        <div className="gc-hero-ic">📅</div>
        <p>Tap below, choose your Google account and tap <b>Allow</b>. You’ll come straight back here, connected.</p>
      </div>
      <button className="btn fire block google-btn" disabled={busy} onClick={connect}>
        <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        {busy ? 'Opening Google…' : 'Sign in with Google'}
      </button>
      <ul className="small muted" style={{ paddingLeft: 18, margin: '12px 0', lineHeight: 1.55 }}>
        <li>BO can only touch the one calendar it creates, <b>BO Plans</b>. It can’t see your other calendars.</li>
        <li>If Google shows “Google hasn’t verified this app”, tap <b>Advanced</b> → <b>Go to BO</b>. That’s normal for a private app.</li>
        <li>Disconnect any time here.</li>
      </ul>
      <button className="small" style={{ color: 'var(--ink2)', textDecoration: 'underline' }} onClick={() => setFallback((v) => !v)}>Can’t sign in? Use a calendar link instead</button>
      {fallback && <div style={{ marginTop: 10 }}><p className="small muted">On a computer: calendar.google.com → Other calendars <b>+</b> → From URL → paste. Google refreshes these slowly (hours).</p><CopyRow label="Calendar link" value={calLink} /></div>}
    </>
  );
}

const inAppBrowser = () => /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|LinkedInApp|GSA\//i.test(navigator.userAgent);
export const isInstalled = isStandalone;

// Shown after the tour (finished or skipped) until BO is on the Home Screen.
export function InstallSheet({ onClose }: { onClose: () => void }) {
  const [canInstall, setCanInstall] = useState(!!window.__bip);
  useEffect(() => { const on = () => setCanInstall(!!window.__bip); window.addEventListener('bo-bip', on); return () => window.removeEventListener('bo-bip', on); }, []);
  const ios = isIOS();
  return (
    <Sheet title="Put Butt Out on your Home Screen" onClose={onClose}>
      <p className="small muted" style={{ marginTop: -4 }}>It opens like an app, full screen, and notifications and quick logging only work from there. 20 seconds.</p>
      {inAppBrowser() && <div className="banner small">You’re inside another app’s browser. First open this page in <b>{ios ? 'Safari' : 'Chrome'}</b>: tap <b>···</b> or <b>⋮</b> → <b>Open in {ios ? 'Safari' : 'browser'}</b>.</div>}
      {ios ? (
        <ol className="install-steps">
          <li><span className="ib">⋯</span> Tap the <b>three dots</b> (or the <b>Share</b> button <span className="ib">⬆︎</span>) at the bottom of Safari.</li>
          <li>Tap <b>Share</b> if you see it, then scroll down and tap <b>Add to Home Screen</b> <span className="ib">⊞</span>.</li>
          <li>Keep the name <b>Butt Out</b> and tap <b>Add</b>.</li>
          <li>Open <b>Butt Out</b> from your Home Screen from now on.</li>
        </ol>
      ) : canInstall ? (
        <button className="btn fire block" style={{ margin: '8px 0 12px' }} onClick={async () => { const e = window.__bip; if (!e) return; await e.prompt(); await e.userChoice; window.__bip = null; onClose(); }}>Install Butt Out</button>
      ) : (
        <ol className="install-steps">
          <li>In <b>Chrome</b>, tap the menu <span className="ib">⋮</span> at the top right.</li>
          <li>Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.</li>
          <li>Open <b>Butt Out</b> from your Home Screen from now on.</li>
        </ol>
      )}
      <button className="btn block" onClick={onClose}>{ios ? 'Done' : 'Later'}</button>
    </Sheet>
  );
}
