import { useCallback, useEffect, useState } from 'react';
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
  const board = [...s.members].sort((a, b) => b.xp - a.xp);
  const link = `${location.origin}${import.meta.env.BASE_URL}?join=${s.invite_code}`;
  const { api } = useApp();
  type Req = { user_id: string; name: string; email: string | null; at: string };
  const [reqs, setReqs] = useState<Req[]>([]);
  const loadReqs = useCallback(() => { if (s.me.is_admin && !api.demo) void api.call<Req[]>('bo_join_requests').then((r) => setReqs(r ?? [])).catch(() => undefined); }, [api, s.me.is_admin]);
  useEffect(() => { loadReqs(); }, [loadReqs, s.notifications.length]);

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

      {reqs.map((r) => (
        <div className="banner" key={r.user_id}>
          <b>{r.name} wants to join</b>
          <div className="small muted" style={{ margin: '2px 0 10px' }}>{r.email ?? 'Google account'} · {timeAgo(r.at)} ago</div>
          <div className="row">
            <button className="btn sm fire" onClick={async () => { const ok = await act('bo_decide_join', { p_user: r.user_id, p_approve: true }, `${r.name} approved. They can set up now.`); if (ok !== undefined) loadReqs(); }}>Approve</button>
            <button className="btn sm" onClick={async () => { const ok = await act('bo_decide_join', { p_user: r.user_id, p_approve: false }, 'Declined'); if (ok !== undefined) loadReqs(); }}>Decline</button>
          </div>
        </div>
      ))}

      <div className="seg" role="tablist">
        <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Leaderboard</button>
        <button className={view === 'feed' ? 'on' : ''} onClick={() => setView('feed')}>Live</button>
      </div>

      {view === 'board' && (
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
                  <b className="count">{m.xp.toLocaleString('en-IN')}</b>
                </button>
              );
            })}
          </div>
        </section>
      )}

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
