import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { Tab } from './ctx';
import { Phoenix } from './ui';

export type Step = { tab: Tab; target?: string; title: string; text: string; action?: 'loghalf' };
export const STEPS: Step[] = [
  { tab: 'today', title: 'Welcome to BO', text: 'A 60-second tour on sample data, so nothing you tap here counts. Your real numbers start right after.' },
  { tab: 'today', target: 'ring', title: 'Today’s allowance', text: 'This ring shows how many you can have today. It’s set at midnight from your baseline, your hobby spending and last week.' },
  { tab: 'today', target: 'log', title: 'Log every one', text: 'Tap +1 or +½ each time. Honest logging is the whole game. You get 5 seconds to undo.' },
  { tab: 'today', target: 'loghalf', title: 'Try it', text: 'Tap +½ now. Practice only, it won’t count.', action: 'loghalf' },
  { tab: 'today', target: 'why', title: 'See the maths', text: 'Any day, tap here to see exactly how today’s number was worked out.' },
  { tab: 'today', target: 'stats', title: 'Streaks and money', text: 'Days within allowance build your 🔥 streak. “Not burned” is what your old self would have smoked, minus what you did.' },
  { tab: 'today', target: 'craving', title: 'When a craving hits', text: 'Open this, play a one-minute game, then decide. Beating it earns XP.' },
  { tab: 'squad', target: 'quest', title: 'Weekly quest', text: 'One target for the whole squad. Hit it and everyone gets +150 XP.' },
  { tab: 'squad', target: 'board', title: 'Leaderboard', text: 'Ranked by XP. Smoking under your allowance earns the most. Tap a friend to challenge them to a duel.' },
  { tab: 'hobbies', target: 'pool', title: 'Your cig money is a pool', text: 'Spend it on NEW hobbies and your allowance drops. ₹4,000 at ₹28 a cig cuts about 0.39 a day, from that day on.' },
  { tab: 'hobbies', target: 'spend', title: 'Log a hobby spend', text: 'One-time buys or monthly and yearly subscriptions. You’ll get a reminder 5 days before each renewal.' },
  { tab: 'plans', target: 'newplan', title: 'Plan things together', text: 'Invite friends and split the cost like Splitwise. Plans you accept appear in your calendar.' },
  { tab: 'plans', target: 'balances', title: 'Who owes whom', text: 'Shares from plans and settle-ups, all in one place.' },
  { tab: 'me', target: 'setup', title: 'Log without opening the app', text: 'Set up the “Water” shortcut: double-tap the back of your iPhone, pick 1 glass or ½ glass. Looks like a water tracker to anyone else.' },
  { tab: 'today', title: 'You’re set', text: 'Your real numbers start now. Replay this tour any time from Me.' },
];

export default function Tour({ step, setStep, setTab, onEnd }: {
  step: number; setStep: (n: number) => void; setTab: (t: Tab) => void; onEnd: () => void;
}) {
  const st = STEPS[step];
  const [rect, setRect] = useState<DOMRect | null>(null);

  const measure = useCallback(() => {
    if (!st.target) { setRect(null); return; }
    const el = document.querySelector(`[data-tour="${st.target}"]`);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [st.target]);

  useEffect(() => {
    setTab(st.tab);
    setRect(null);
    const t1 = setTimeout(() => {
      const el = st.target ? document.querySelector(`[data-tour="${st.target}"]`) : null;
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); else window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 80);
    const t2 = setTimeout(measure, 520);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [step, st.tab, st.target, setTab, measure]);

  useLayoutEffect(() => {
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure); };
  }, [measure]);

  const pad = 8;
  const vh = window.innerHeight;
  const below = rect ? rect.bottom + 150 < vh - 40 || rect.top < 220 : false;
  const cardTop = rect ? (below ? Math.min(vh - 200, rect.bottom + pad + 16) : Math.max(16, rect.top - pad - 16 - 170)) : vh / 2 - 120;
  const arrowLeft = rect ? Math.max(24, Math.min(window.innerWidth - 48, rect.left + rect.width / 2 - 9)) : 0;
  const last = step === STEPS.length - 1;

  return (
    <>
      {!st.action && <div className="tour-block" onClick={(e) => e.stopPropagation()} />}
      {rect ? <div className="tour-hole" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
        : <div className="tour-hole" style={{ top: vh / 2, left: '50%', width: 0, height: 0 }} />}
      <div className="tour-card" style={{ top: cardTop }} role="dialog" aria-live="polite" aria-label={st.title}>
        {rect && <span className="arrow" style={below ? { top: -8, left: arrowLeft - 16 } : { bottom: -8, left: arrowLeft - 16 }} />}
        <div className="tour-prog"><i style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
        {!st.target && <div style={{ marginBottom: 6 }}><Phoenix size={44} /></div>}
        <h3>{st.title}</h3>
        <p>{st.text}</p>
        <div className="row between">
          {last ? <span /> : <button className="btn sm" onClick={onEnd}>Skip</button>}
          <div className="row">
            <span className="small muted">{step + 1}/{STEPS.length}</span>
            {step > 0 && !last && <button className="btn sm" onClick={() => setStep(step - 1)}>Back</button>}
            {!st.action && <button className="btn sm fire" onClick={() => (last ? onEnd() : setStep(step + 1))}>{last ? 'Let’s go' : 'Next'}</button>}
          </div>
        </div>
      </div>
    </>
  );
}
