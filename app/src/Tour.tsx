import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { Tab, PlansSeg } from './ctx';
import { Phoenix } from './ui';

export type Step = { tab: Tab; seg?: PlansSeg; target?: string; title: string; text: string; action?: 'loghalf' };
export const STEPS: Step[] = [
  { tab: 'today', title: 'Welcome to Butt Out', text: 'A quick tour on sample data, so nothing you tap here counts. On a disposable vape? You’ll get one daily check-in instead of tapping +1. Everything else is the same.' },
  { tab: 'today', target: 'ring', title: 'Today’s allowance', text: 'How much you can have today. Set at 4am from your starting number, your hobby spending, and what you saved or overspent earlier this week. The day runs 4am to 4am.' },
  { tab: 'today', target: 'week', title: 'Your weekly budget', text: 'Weeks run Tuesday to Monday. Smoke less today and the rest of the week gets more. Every Tuesday, what’s left turns into up to +500 XP.' },
  { tab: 'today', target: 'log', title: 'Log every one', text: 'Tap +1 or +½ each time. Vapers: check in once a day with what your vape is at. Honest logging is the whole game. 5 seconds to undo.' },
  { tab: 'today', target: 'loghalf', title: 'Try it', text: 'Tap +½ now. Practice only, it won’t count.', action: 'loghalf' },
  { tab: 'today', target: 'why', title: 'See the maths', text: 'Any day, tap here to see exactly how today’s number was worked out.' },
  { tab: 'today', target: 'quit', title: 'Your quit date', text: 'How far you’ve cut, how much time is left, and whether your trend gets you to zero in time. Pulling the date in earns XP; pushing it back costs XP and the squad sees it.' },
  { tab: 'stats', target: 'insights', title: 'Trends', text: 'What your logs say: your riskiest hours, heaviest days, whether your first one is moving later. Plan around it.' },
  { tab: 'stats', target: 'trendchart', title: 'On pace?', text: 'Your 7-day average, the path to your quit date, and where your current trend lands. Green means on pace.' },
  { tab: 'today', target: 'sessions', title: 'Your routines', text: 'Hobbies you’ve planned show up here on their days. Tap Done after each one to keep the streak.' },
  { tab: 'today', target: 'craving', title: 'When a craving hits', text: 'Open this, play a one-minute game, then decide. XP once a day: it’s about showing up daily, not tapping more.' },
  { tab: 'today', target: 'refresh', title: 'Refresh', text: 'If something looks out of date, tap here to load the latest version.' },
  { tab: 'play', target: 'daily', title: 'Daily challenge', text: 'A new one every day for the whole squad. Finish it, claim +25 XP.' },
  { tab: 'play', target: 'quest', title: 'Weekly quest', text: 'One target for the whole squad. Hit it and everyone gets +150 XP.' },
  { tab: 'play', target: 'games', title: 'Games and duels', text: 'Quick games, and duels: stake XP on who smokes less over 1, 3 or 7 days. Fair for everyone, because it compares shares of your own allowance.' },
  { tab: 'squad', target: 'board', title: 'Leaderboard', text: 'Ranked by squad score: points from what you actually do. The weekly payout goes by the share of your budget left, so a 5-a-day and a 25-a-day smoker compete fairly.' },
  { tab: 'squad', target: 'howpoints', title: 'How points work', text: 'Every rule in one place: daily points, once-a-day bonuses, streaks, and what counts for your level but not the board.' },
  { tab: 'squad', target: 'invite', title: 'Bring friends', text: 'Share your own invite link. If a friend’s link gets lost they can ask to join, and any member can approve them.' },
  { tab: 'plans', seg: 'plans', target: 'newplan', title: 'One + Add for everything', text: 'A plan like a Google Calendar event (repeat, guests, location, notes, attachments), a one-off buy, or a subscription.' },
  { tab: 'plans', seg: 'hobbies', target: 'pool', title: 'Your cig money is a pool', text: 'Spend it on NEW hobbies only: things you’re starting fresh, not food, bills or what you already do. Every new-hobby rupee lowers your daily allowance.' },
  { tab: 'plans', seg: 'hobbies', target: 'hobbycheck', title: 'Keep each other honest', text: 'Every new hobby shows here. If you know a friend already did it, tap “Not new?”. If most of the squad agrees, its spending stops counting.' },
  { tab: 'me', target: 'setup', title: 'Log without opening the app', text: 'Apple Intelligence builds a “Water” shortcut from one prompt. Triple-tap the back of your iPhone, pick 1 glass or ½ glass. Looks like a water tracker to anyone else.' },
  { tab: 'me', target: 'calendar', title: 'Plans in your calendar', text: 'Google: sign in once and plans land in a “BO Plans” calendar within seconds. iPhone: one tap to Apple Calendar.' },
  { tab: 'today', title: 'You’re set', text: 'Your real numbers start now. Next: put Butt Out on your Home Screen. Replay this tour any time from Me.' },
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
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); else document.querySelector('.app')?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 80);
    const t2 = setTimeout(measure, 520);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [step, st.tab, st.seg, st.target, setTab, setSeg, measure]);

  useLayoutEffect(() => {
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, { capture: true }); };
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
