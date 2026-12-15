import { useState } from 'react';
import JoinRequests from './JoinRequests';
import HobbyChecks from './HobbyChecks';
import { useApp } from '../ctx';
import { Sheet, Av } from '../ui';
import { diffDays } from '../insights';
import { BADGES, half, level, timeAgo, type Member } from '../lib';
import { DuelForm } from './Play';

export default function Squad() {
  const { s, who, toast, act, raw } = useApp();
  const [removing, setRemoving] = useState(false);
  const [view, setView] = useState<'board' | 'feed'>('board');
  const [pick, setPick] = useState<Member | null>(null);
  const score = (id: string) => raw?.scores?.find((x) => x.id === id)?.score;
  const board = [...s.members].sort((a, b) => (score(b.id) ?? b.xp) - (score(a.id) ?? a.xp) || b.xp - a.xp);
  const [why, setWhy] = useState(false);
  const link = `${location.origin}${import.meta.env.BASE_URL}?join=${s.invite_code}&by=${s.me.id}`;


  async function invite() {
    try {
      if (navigator.share) { await navigator.share({ title: 'BO', text: 'Join our squad on BO', url: link }); return; }
    } catch { /* fall through to copy */ }
    try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { toast(link); }
  }

  return (
    <>
      <header className="top"><div><h1>Squad</h1><div className="sub">{s.members.length} in the group</div></div>
        <button className="btn sm fire" onClick={invite} data-tour="invite">Invite</button></header>

      <JoinRequests />

      <div className="seg" role="tablist">
        <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Leaderboard</button>
        <button className={view === 'feed' ? 'on' : ''} onClick={() => setView('feed')}>Live</button>
      </div>

      {view === 'board' && (
        <>
        <div className="row between" style={{ margin: '0 4px 8px' }}><span className="small muted">Ranked by squad score: XP from what you actually do.</span>
          <button className="small" data-tour="howpoints" style={{ color: 'var(--fire)', fontWeight: 700 }} onClick={() => setWhy(true)}>How it works</button></div>
        <section className="card tight" data-tour="board">
          <div className="list">
            {board.map((m, i) => {
              const lv = level(m.xp);
              const allow = m.today_allowance;
              return (
                <button key={m.id} onClick={() => m.id !== s.me.id && setPick(m)} style={{ width: '100%', textAlign: 'left' }}>
                  <b className={'rank r' + (i + 1)}>{i + 1}</b>
                  <div className="avatar"><Av v={m.avatar} size={40} /></div>
                  <div className="grow">
                    <div className="t">{m.name}{m.id === s.me.id && m.name !== 'You' ? ' (you)' : ''}</div>
                    <div className="s">{lv.name} · {m.streak}🔥 · {m.cut_pct == null ? 'new' : `${m.cut_pct}% cut`} · today {half(m.today_smoked)}/{allow == null ? '–' : half(allow)}</div>
                    {(() => { const q = raw?.quit.find((x) => x.id === m.id); if (!q?.quit_date) return null;
                      const left = diffDays(s.today, q.quit_date), tot = Math.max(1, diffDays(q.quit_set_on ?? s.today, q.quit_date));
                      const moved = q.quit_first && q.quit_date > q.quit_first;
                      return <div className="s" style={{ marginTop: 2 }}>🎯 {left > 0 ? `${left}d to quit` : 'quit day!'} · {Math.round(Math.min(1, (tot - left) / tot) * 100)}% of the way{moved ? ' · moved back' : ''}</div>; })()}
                  </div>
                  <div style={{ textAlign: 'right' }}><b className="count">{(score(m.id) ?? m.xp).toLocaleString('en-IN')}</b>
                    {score(m.id) !== undefined && <div className="small muted">{m.xp.toLocaleString('en-IN')} XP</div>}</div>
                </button>
              );
            })}
          </div>
        </section>
        </>
      )}
      {why && (
        <Sheet title="How points work" onClose={() => setWhy(false)}>
          <p className="small" style={{ marginTop: -4 }}>Built so the same effort scores the same for everyone, whether you started at 5 a day or 25, and so points come from showing up every day, not from tapping more.</p>
          <div className="card" style={{ background: 'var(--card2)' }}><b>Every week (the big one)</b>
            <ul className="small" style={{ paddingLeft: 18, margin: '6px 0 0', lineHeight: 1.6 }}>
              <li>Your week runs Tuesday to Monday. Your budget = 7 days of your allowance.</li>
              <li>Smoke less on a day and the rest of the week gets more. Go over and the rest gets less.</li>
              <li>Every Tuesday, what’s left turns into XP: up to <b>+500</b>, by the share left. Half your budget left = +250. Over budget: down to <b>−500</b>.</li>
            </ul></div>
          <div className="card" style={{ background: 'var(--card2)' }}><b>Every day</b>
            <ul className="small" style={{ paddingLeft: 18, margin: '6px 0 0', lineHeight: 1.6 }}>
              <li>Within today’s number: <b>+20</b> clean-day bonus.</li>
              <li>Streaks of clean days: +30 at 3, +100 at 7, +500 at 30, +2,000 at 100.</li>
            </ul></div>
          <div className="card" style={{ background: 'var(--card2)' }}><b>Once a day, max</b>
            <ul className="small" style={{ paddingLeft: 18, margin: '6px 0 0', lineHeight: 1.6 }}>
              <li>Beat a craving +10 · play a game +10 · daily challenge +25</li>
              <li>Routines +15 each, up to 2 a day · a one-off plan +40</li>
              <li>Routine streak bonus: +50 once a week, +200 once a month</li>
            </ul></div>
          <div className="card" style={{ background: 'var(--card2)' }}><b>Together</b>
            <ul className="small" style={{ paddingLeft: 18, margin: '6px 0 0', lineHeight: 1.6 }}>
              <li>Weekly squad quest +150 each · duels: winner takes the stake from the loser</li>
              <li>Late joiners start with the squad’s average score, so nobody starts behind</li>
            </ul></div>
          <div className="card" style={{ background: 'var(--card2)' }}><b>Counts for your level, not the leaderboard</b>
            <ul className="small" style={{ paddingLeft: 18, margin: '6px 0 0', lineHeight: 1.6 }}>
              <li>Setting your quit date (+50), pulling it in (+25), pushing it back (−100)</li>
              <li>New hobbies (+25 each), and the New Hobby / Renaissance badges</li>
            </ul></div>
          <p className="small muted">Everything rests on honest logging. Days you didn’t log score nothing until you confirm them.</p>
        </Sheet>
      )}

      {view === 'feed' && <HobbyChecks />}
      {view === 'feed' && (
        <section className="card tight">
          <div className="list">
            {s.feed.length === 0 && <div className="muted small">Quiet so far.</div>}
            {s.feed.map((f) => {
              const m = who(f.user_id);
              return (
                <div key={f.id} className="feeditem">
                  <div className="avatar sm"><Av v={m?.avatar ?? '🏆'} size={30} /></div>
                  <div className="grow s"><b>{m?.name ?? 'Squad'}</b> {f.text}</div>
                  <span className="small muted">{timeAgo(f.at)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}
      <p className="small muted" style={{ margin: '0 4px' }}>Tap a friend to see their badges or challenge them to a duel.</p>

      {pick && (
        <Sheet title={<><Av v={pick.avatar} size={26} /> {pick.name}</>} onClose={() => { setPick(null); setRemoving(false); }}>
          <div className="grid2" style={{ marginBottom: 14 }}>
            <div className="stat"><div className="v">{pick.xp.toLocaleString('en-IN')}</div><div className="k">XP · {level(pick.xp).name}</div></div>
            <div className="stat"><div className="v">{pick.cut_pct == null ? '–' : `${pick.cut_pct}%`}</div><div className="k">cut from {half(pick.baseline)}/day</div></div>
          </div>
          {pick.badges.length > 0 && <div className="chips" style={{ marginBottom: 14 }}>{pick.badges.map((b) => <span key={b} className="pill">{BADGES[b]?.icon} {BADGES[b]?.label ?? b}</span>)}</div>}
          <DuelForm opponent={pick} onDone={() => setPick(null)} />
          {s.me.is_admin && (removing ? (
            <div className="banner" style={{ marginTop: 12 }}>
              <b>Remove {pick.name}?</b>
              <div className="small muted" style={{ margin: '4px 0 10px' }}>Deletes their logs, XP, plans they host and balances. They’d need a new invite to come back.</div>
              <div className="row"><button className="btn sm" onClick={() => setRemoving(false)}>Keep</button>
                <button className="btn sm danger" onClick={async () => { const ok = await act('bo_remove_member', { p_uid: pick.id }, `${pick.name} removed`); if (ok !== undefined) { setRemoving(false); setPick(null); } }}>Remove</button></div>
            </div>
          ) : <button className="btn ghost block" style={{ marginTop: 8, color: 'var(--bad)' }} onClick={() => setRemoving(true)}>Remove from squad</button>)}
        </Sheet>
      )}
    </>
  );
}
