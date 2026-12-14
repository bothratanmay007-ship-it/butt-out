import { useState } from 'react';
import { useApp } from '../ctx';
import { Sheet } from '../ui';
import { BADGES, half, level, num, timeAgo, dateOnly, type Member } from '../lib';

export default function Squad() {
  const { s, act, who, toast } = useApp();
  const [view, setView] = useState<'board' | 'feed' | 'duels'>('board');
  const [pick, setPick] = useState<Member | null>(null);
  const [stake, setStake] = useState(100);
  const [days, setDays] = useState(3);
  const board = [...s.members].sort((a, b) => b.xp - a.xp);
  const q = s.quest;
  const link = `${location.origin}${import.meta.env.BASE_URL}?join=${s.invite_code}`;
  const myDuels = s.duels.filter((d) => d.status === 'pending' || d.status === 'active' || d.status === 'done');

  async function invite() {
    const text = `Join our squad on BO: ${link}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'BO', text, url: link }); return; }
    } catch { /* fall through to copy */ }
    try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { toast(link); }
  }

  return (
    <>
      <header className="top"><div><h1>Squad</h1><div className="sub">{s.members.length} in the group</div></div>
        <button className="btn sm fire" onClick={invite} data-tour="invite">Invite</button></header>

      {q && (
        <section className="card" data-tour="quest">
          <div className="row between"><h3 style={{ margin: 0 }}>Weekly quest · +150 XP each</h3>
            <span className="pill fire">{Math.min(num(q.progress), num(q.target))}/{q.target}</span></div>
          <div style={{ fontWeight: 650, margin: '6px 0 10px' }}>{q.title}</div>
          <div className="xpbar"><i style={{ width: `${Math.min(100, (num(q.progress) / Math.max(1, num(q.target))) * 100)}%` }} /></div>
        </section>
      )}

      <div className="seg" role="tablist">
        <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Leaderboard</button>
        <button className={view === 'feed' ? 'on' : ''} onClick={() => setView('feed')}>Live</button>
        <button className={view === 'duels' ? 'on' : ''} onClick={() => setView('duels')}>Duels</button>
      </div>

      {view === 'board' && (
        <section className="card tight" data-tour="board">
          <div className="list">
            {board.map((m, i) => {
              const lv = level(m.xp);
              const allow = m.today_allowance;
              return (
                <button key={m.id} onClick={() => m.id !== s.me.id && setPick(m)} style={{ width: '100%', textAlign: 'left' }}>
                  <b style={{ width: 22, color: i < 3 ? 'var(--fire)' : 'var(--ink2)' }}>{i + 1}</b>
                  <div className="avatar">{m.avatar}</div>
                  <div className="grow">
                    <div className="t">{m.name}{m.id === s.me.id && m.name !== 'You' ? ' (you)' : ''}</div>
                    <div className="s">{lv.name} · {m.streak}🔥 · {m.cut_pct == null ? 'new' : `${m.cut_pct}% cut`} · today {half(m.today_smoked)}/{allow == null ? '–' : half(allow)}</div>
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
                  <div className="avatar sm">{m?.avatar ?? '🏆'}</div>
                  <div className="grow s"><b>{m?.name ?? 'Squad'}</b> {f.text}</div>
                  <span className="small muted">{timeAgo(f.at)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {view === 'duels' && (
        <>
          <p className="small muted" style={{ margin: '0 4px 10px' }}>Tap a friend on the leaderboard to challenge them. Lower share of your own allowance used wins the stake.</p>
          <section className="card tight">
            <div className="list">
              {myDuels.length === 0 && <div className="muted small">No duels yet.</div>}
              {myDuels.map((d) => {
                const a = who(d.challenger), b = who(d.opponent);
                return (
                  <div key={d.id} style={{ flexWrap: 'wrap' }}>
                    <div className="grow">
                      <div className="t">{a?.avatar} {a?.name} vs {b?.avatar} {b?.name}</div>
                      <div className="s">{d.stake} XP · {d.days} day{d.days > 1 ? 's' : ''} · {d.status === 'active' ? `${dateOnly(d.start_day!)}–${dateOnly(d.end_day!)}`
                        : d.status === 'done' ? (d.winner ? `${who(d.winner)?.name} won` : 'tie') : d.status}</div>
                    </div>
                    {d.status === 'pending' && d.opponent === s.me.id && (
                      <div className="row"><button className="btn sm fire" onClick={() => act('bo_duel_respond', { p_id: d.id, p_accept: true }, 'Duel on! Starts tomorrow')}>Accept</button>
                        <button className="btn sm" onClick={() => act('bo_duel_respond', { p_id: d.id, p_accept: false }, 'Declined')}>Decline</button></div>
                    )}
                    {d.status === 'pending' && d.challenger === s.me.id && (
                      <button className="btn sm" onClick={() => act('bo_duel_cancel', { p_id: d.id }, 'Withdrawn')}>Withdraw</button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {pick && (
        <Sheet title={`${pick.avatar} ${pick.name}`} onClose={() => setPick(null)}>
          <div className="grid2" style={{ marginBottom: 14 }}>
            <div className="stat"><div className="v">{pick.xp.toLocaleString('en-IN')}</div><div className="k">XP · {level(pick.xp).name}</div></div>
            <div className="stat"><div className="v">{pick.cut_pct == null ? '–' : `${pick.cut_pct}%`}</div><div className="k">cut from {half(pick.baseline)}/day</div></div>
          </div>
          {pick.badges.length > 0 && <div className="chips" style={{ marginBottom: 14 }}>{pick.badges.map((b) => <span key={b} className="pill">{BADGES[b]?.icon} {BADGES[b]?.label ?? b}</span>)}</div>}
          <div className="card">
            <h2>Challenge to a duel</h2>
            <p className="small muted" style={{ marginTop: -4 }}>Starts tomorrow. Whoever uses a lower share of their own allowance wins the stake.</p>
            <div className="field"><span>Length</span><div className="chips">{[1, 3, 7].map((d) => <button key={d} className={'chip' + (days === d ? ' on' : '')} onClick={() => setDays(d)}>{d} day{d > 1 ? 's' : ''}</button>)}</div></div>
            <div className="field"><span>Stake · you have {s.xp.toLocaleString('en-IN')} XP</span><div className="chips">{[50, 100, 250, 500].map((x) => <button key={x} className={'chip' + (stake === x ? ' on' : '')} onClick={() => setStake(x)}>{x} XP</button>)}</div></div>
            <button className="btn fire block" disabled={s.xp < stake}
              onClick={async () => { const r = await act('bo_duel_create', { p_opponent: pick.id, p_stake: stake, p_days: days }, 'Challenge sent'); if (r !== undefined) setPick(null); }}>
              {s.xp < stake ? `Need ${stake} XP` : `Challenge for ${stake} XP`}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
