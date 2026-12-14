import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { Tab, PlansSeg } from './ctx';
import { Phoenix } from './ui';

export type Step = { tab: Tab; seg?: PlansSeg; target?: string; title: string; text: string; action?: 'loghalf' };
export const STEPS: Step[] = [
  { tab: 'today', title: 'Welcome to BO', text: 'A one-minute tour on sample data, so nothing you tap here counts. Your real numbers start right after.' },
  { tab: 'today', target: 'ring', title: 'Today’s allowance', text: 'This ring shows how many you can have today. It’s set at midnight from your baseline, your hobby spending and last week.' },
  { tab: 'today', target: 'log', title: 'Log every one', text: 'Tap +1 or +½ each time. Honest logging is the whole game. You get 5 seconds to undo.' },
  { tab: 'today', target: 'loghalf', title: 'Try it', text: 'Tap +½ now. Practice only, it won’t count.', action: 'loghalf' },
  { tab: 'today', target: 'why', title: 'See the maths', text: 'Any day, tap here to see exactly how today’s number was worked out.' },
  { tab: 'today', target: 'quit', title: 'Your quit date', text: 'How far you’ve cut, how much time is left, and whether your trend gets you to zero in time. Tap Trends for when you smoke most and what’s changing.' },
  { tab: 'today', target: 'sessions', title: 'Your routines', text: 'Habits you’ve planned show up here on their days. Tap Done after each one: +15 XP and a streak.' },
  { tab: 'today', target: 'craving', title: 'When a craving hits', text: 'Open this, play a one-minute game, then decide. Beating it earns XP.' },
  { tab: 'play', target: 'daily', title: 'Daily challenge', text: 'A new one every day for the whole squad. Finish it, claim +25 XP.' },
  { tab: 'play', target: 'quest', title: 'Weekly quest', text: 'One target for the whole squad. Hit it and everyone gets +150 XP.' },
  { tab: 'play', target: 'games', title: 'Games and duels', text: 'Quick games for XP, and duels: stake XP on who smokes less over 1, 3 or 7 days.' },
  { tab: 'squad', target: 'board', title: 'Leaderboard', text: 'Ranked by squad score: XP from what you actually do, like days under your allowance, streaks and beaten cravings. Setup rewards don’t count.' },
  { tab: 'plans', seg: 'plans', target: 'newplan', title: 'One + Add for everything', text: 'A plan (like a calendar invite), a one-off buy or a subscription. Calendar shows what you’re doing; Money shows what it cost and who owes whom.' },
  { tab: 'plans', seg: 'hobbies', target: 'pool', title: 'Your cig money is a pool', text: 'Spend it on NEW hobbies only, things you’re starting fresh, not food, bills or what you already do. ₹4,000 at ₹28 a cig cuts about 0.39 a day. Friends can flag a hobby that isn’t really new.' },
  { tab: 'me', target: 'setup', title: 'Log without opening the app', text: 'Apple Intelligence builds a “Water” shortcut from one prompt. Triple-tap the back of your iPhone, pick 1 glass or ½ glass. Looks like a water tracker to anyone else.' },
  { tab: 'today', title: 'You’re set', text: 'Your real numbers start now. Replay this tour any time from Me.' },
];

export default function Tour({ step, setStep, setTab, setSeg, onEnd }: {
  step: number; setStep: (n: number) => void; setTab: (t: Tab) => void; setSeg: (s: PlansSeg) => void; onEnd: () => void;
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
    if (st.seg) setSeg(st.seg);
    setRect(null);
    const t1 = setTimeout(() => {
      const el = st.target ? document.querySelector(`[data-tour="${st.target}"]`) : null;
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); else window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 80);
    const t2 = setTimeout(measure, 520);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [step, st.tab, st.seg, st.target, setTab, setSeg, measure]);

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
