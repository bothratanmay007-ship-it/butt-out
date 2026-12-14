import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../ctx';
import { Sheet } from '../ui';
import { FN } from '../api';

// Ready-made iPhone shortcut (iCloud link). When set, iPhone setup becomes: copy code → tap → paste.
export const SHORTCUT_ICLOUD = '';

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
  const [mode, setMode] = useState<'pick' | 'quick' | 'build' | 'ai'>('pick');

  const backTap: Step = {
    title: 'Set it to a double-tap on the back',
    body: <>
      <p>Open <b>Settings</b> → <b>Accessibility</b> → <b>Touch</b> → <b>Back Tap</b> → <b>Double Tap</b>, scroll to <b>Shortcuts</b> and pick <b>Water</b>.</p>
      <p className="small muted">Other ways to run it: the <b>Action Button</b> (iPhone 15 Pro and later: Settings → Action Button → Shortcut → Water), a <b>Control Center</b> button, a Home Screen widget, or say “<b>Hey Siri, Water</b>”.</p>
      <p className="small muted">Apple doesn’t let websites open Settings pages directly, so this one is by hand.</p>
    </>,
    mock: <div className="mock-list"><div>Back Tap</div><div className="on">Double Tap <span>Water ›</span></div><div>Triple Tap <span>None ›</span></div></div>,
  };
  const test: Step = {
    title: 'Test it',
    body: <>
      <p>First check your code here. This logs nothing:</p>
      <TestButton token={t?.quicklog} />
      <p style={{ marginTop: 12 }}>Then double-tap the back of your phone, pick <b>½ glass</b>, and you should see <b>💧 Logged</b>. Open BO and you’ll see it on Today; tap it there to remove the test.</p>
      <p className="small muted">The first run, iPhone asks “Allow Water to connect to supabase.co?” Tap <b>Always Allow</b> so it never asks again.</p>
    </>,
  };

  const quickSteps: Step[] = [
    { title: 'Copy your private code', body: <><p>The shortcut asks for this once, when you add it.</p>{t && <CopyRow label="Your code" value={t.quicklog} />}</> },
    { title: 'Add the shortcut', body: <>
      <p>Tap below, then <b>Add Shortcut</b>. When it asks for your BO code, paste it.</p>
      <a className="btn fire block" href={SHORTCUT_ICLOUD} target="_blank" rel="noreferrer">Get the Water shortcut</a>
    </> },
    backTap, test,
  ];

  const aiSteps: Step[] = [
    { title: 'Copy your prompt', body: <>
      <p>This prompt already has your private links in it. Needs iOS 27 and an iPhone with Apple Intelligence (15 Pro or newer).</p>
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

  return (
    <Sheet title="iPhone quick log" onClose={onClose}>
      {!isIOS() && <div className="banner small">Do this on your iPhone. Open BO there, then Me → iPhone setup.</div>}
      {mode === 'pick' && (
        <>
          <p className="small muted">Log from the back of your phone without opening BO. It shows up as a water tracker.</p>
          <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setMode('ai')}>
            <div className="grow"><b>Let Apple Intelligence build it</b><div className="small muted">Copy one prompt, paste it in Shortcuts. iOS 27, iPhone 15 Pro or newer.</div></div><span className="pill fire">Fastest</span></button>
          {SHORTCUT_ICLOUD && <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setMode('quick')}>
            <div className="grow"><b>One-tap setup</b><div className="small muted">Add a ready-made shortcut and paste your code. About 30 seconds.</div></div><span className="muted">›</span></button>}
          <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setMode('build')}>
            <div className="grow"><b>Build it yourself</b><div className="small muted">Seven guided steps. About 2 minutes.</div></div><span className="muted">›</span></button>
        </>
      )}
      {mode === 'quick' && <Stepper steps={quickSteps} onDone={onClose} />}
      {mode === 'build' && <Stepper steps={buildSteps} onDone={onClose} />}
      {mode === 'ai' && <Stepper steps={aiSteps} onDone={onClose} />}
      {mode !== 'pick' && <p className="small muted" style={{ marginTop: 14 }}>Your code and links are private. If someone else gets them, reset them in Me → Reset links.</p>}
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
        ? <button className="btn fire block" onClick={async () => { const e = window.__bip; if (!e) return; await e.prompt(); const r = await e.userChoice; if (r.outcome === 'accepted') setInstalled(true); window.__bip = null; setCanInstall(false); }}>Install BO</button>
        : <p>In <b>Chrome</b>, tap the menu <b>⋮</b> (top right) → <b>Install app</b> or <b>Add to Home screen</b> → <b>Install</b>.</p>}
      <p className="small muted" style={{ marginTop: 10 }}>The icon is called <b>BO</b>.</p>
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

export function CalendarSetup({ onClose }: { onClose: () => void }) {
  const t = useTokens();
  const https = `${FN}/cal-feed?t=${t?.calendar ?? '…'}`;
  const webcal = https.replace(/^https:/, 'webcal:');
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const [which, setWhich] = useState<'pick' | 'apple' | 'google'>('pick');
  const apple: Step[] = [
    { title: 'Subscribe', body: <><p>Tap below, then <b>Subscribe</b> → <b>Add</b>. A calendar called <b>Plans</b> appears.</p><a className="btn fire block" href={webcal}>Add to Apple Calendar</a></> },
    { title: 'Make it update quickly', body: <p>Settings → <b>Calendar</b> → <b>Accounts</b> → <b>Subscribed Calendars</b> → <b>Plans</b> → set <b>Auto-refresh</b> to every 15 minutes. Plans you accept then show up within minutes.</p> },
  ];
  const goog: Step[] = [
    { title: 'Add it to Google Calendar', body: <><p>Tap below. Google Calendar opens and asks “Add calendar?” Tap <b>Add</b>.</p><a className="btn fire block" href={google} target="_blank" rel="noreferrer">Add to Google Calendar</a>
      <p className="small muted" style={{ marginTop: 10 }}>If it doesn’t work on your phone, open it on a computer: calendar.google.com → Other calendars <b>+</b> → From URL → paste this:</p><CopyRow label="Calendar link" value={https} /></> },
    { title: 'Show it on your phone', body: <p>In the Google Calendar app: menu → <b>Settings</b> → <b>Plans</b> → turn on <b>Sync</b>.</p> },
    { title: 'Know the delay', body: <p>Google checks linked calendars every few hours, sometimes up to a day. For a plan you need right now, use <b>Add to calendar</b> on the plan itself.</p> },
  ];
  return (
    <Sheet title="Calendar" onClose={onClose}>
      {which === 'pick' && (
        <>
          <p className="small muted">Plans you say yes to land in your calendar on their own, under a calendar called <b>Plans</b>. Set it up once.</p>
          <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setWhich('apple')}><div className="grow"><b>Apple Calendar</b><div className="small muted">iPhone, iPad, Mac. Updates in minutes.</div></div><span className="muted">›</span></button>
          <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setWhich('google')}><div className="grow"><b>Google Calendar</b><div className="small muted">Android or Google users. Slower to update.</div></div><span className="muted">›</span></button>
        </>
      )}
      {which === 'apple' && <Stepper steps={apple} onDone={onClose} />}
      {which === 'google' && <Stepper steps={goog} onDone={onClose} />}
    </Sheet>
  );
}
