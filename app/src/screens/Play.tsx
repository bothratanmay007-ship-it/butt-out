import { useState } from 'react';
import { useApp } from '../ctx';
import { Sheet, Av } from '../ui';
import { level, num, dateOnly, type Member, play } from '../lib';

export function DuelForm({ opponent, onDone }: { opponent?: Member; onDone: () => void }) {
  const { s, act } = useApp();
  const others = s.members.filter((m) => m.id !== s.me.id);
  const [who, setWho] = useState<string | null>(opponent?.id ?? others[0]?.id ?? null);
  const [stake, setStake] = useState(100);
  const [days, setDays] = useState(3);
  return (
    <div className="card">
      <h2>Challenge to a duel</h2>
      <p className="small muted" style={{ marginTop: -4 }}>Starts tomorrow. Whoever uses a lower share of their own allowance wins the stake.</p>
      {!opponent && (
        <div className="field"><span>Who</span><div className="chips">
          {others.length === 0 && <span className="small muted">Invite friends first (Squad → Invite).</span>}
          {others.map((m) => <button key={m.id} className={'chip' + (who === m.id ? ' on' : '')} onClick={() => setWho(m.id)}><Av v={m.avatar} /> {m.name}</button>)}
        </div></div>
      )}
      <div className="field"><span>Length</span><div className="chips">{[1, 3, 7].map((d) => <button key={d} className={'chip' + (days === d ? ' on' : '')} onClick={() => setDays(d)}>{d} day{d > 1 ? 's' : ''}</button>)}</div></div>
      <div className="field"><span>Stake · you have {s.xp.toLocaleString('en-IN')} XP</span><div className="chips">{[50, 100, 250, 500].map((x) => <button key={x} className={'chip' + (stake === x ? ' on' : '')} onClick={() => setStake(x)}>{x} XP</button>)}</div></div>
      <button className="btn fire block" disabled={s.xp < stake || !who}
        onClick={async () => { const r = await act('bo_duel_create', { p_opponent: who, p_stake: stake, p_days: days }, 'Challenge sent'); if (r !== undefined) { play('start'); onDone(); } }}>
        {s.xp < stake ? `Need ${stake} XP` : `Challenge for ${stake} XP`}
      </button>
    </div>
  );
}

const GAMES = [
  { k: 'breathe' as const, icon: '🌬️', name: 'Breathe', sub: '6 slow breaths' },
  { k: 'react' as const, icon: '⚡', name: 'Reflex', sub: '5 rounds' },
  { k: 'memory' as const, icon: '🧠', name: 'Memory', sub: '6 pairs' },
];

export default function Play() {
  const { s, act, who, openCraving } = useApp();
  const [duel, setDuel] = useState(false);
  const lv = level(s.xp);
  const rank = [...s.members].sort((a, b) => b.xp - a.xp).findIndex((m) => m.id === s.me.id) + 1;
  const q = s.quest, d = s.daily;
  const duels = s.duels.filter((x) => ['pending', 'active', 'done'].includes(x.status));

  return (
    <>
      <header className="top"><div><h1>Play</h1><div className="sub">Earn XP, climb the board</div></div></header>

      <section className="card play-hero">
        <div className="row between">
          <div><div className="small muted">Level</div><div style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>{lv.name}</div></div>
          <div style={{ textAlign: 'right' }}><div className="small muted">Squad rank</div><div style={{ fontSize: 30, fontWeight: 800 }}>#{rank}<span className="muted" style={{ fontSize: 16 }}> of {s.members.length}</span></div></div>
        </div>
        <div className="xpbar" style={{ margin: '12px 0 6px' }}><i style={{ width: `${lv.pct * 100}%` }} /></div>
        <div className="small muted">{s.xp.toLocaleString('en-IN')} XP{lv.next ? ` · ${lv.toNext.toLocaleString('en-IN')} to ${lv.next}` : ''}</div>
      </section>

      <section className="card" data-tour="daily">
        <div className="row between"><h3 style={{ margin: 0 }}>Today’s challenge · +25 XP</h3>
          <span className={'pill' + (d.claimed ? ' good' : ' fire')}>{d.claimed ? 'Claimed' : `${d.progress}/${d.goal}`}</span></div>
        <div style={{ fontWeight: 700, fontSize: 18, margin: '6px 0 10px' }}>{d.title}</div>
        <div className="xpbar" style={{ marginBottom: 12 }}><i style={{ width: `${(Math.min(d.progress, d.goal) / Math.max(1, d.goal)) * 100}%` }} /></div>
        {!d.claimed && <button className="btn fire block" disabled={!d.ready} onClick={async () => { const r = await act('bo_claim_daily', {}, '+25 XP'); if (r !== undefined) play('coin'); }}>{d.ready ? 'Claim +25 XP' : 'Not done yet'}</button>}
      </section>

      {q && (
        <section className="card" data-tour="quest">
          <div className="row between"><h3 style={{ margin: 0 }}>Weekly squad quest · +150 XP each</h3>
            <span className="pill fire">{Math.min(num(q.progress), num(q.target))}/{q.target}</span></div>
          <div style={{ fontWeight: 650, margin: '6px 0 10px' }}>{q.title}</div>
          <div className="xpbar"><i style={{ width: `${Math.min(100, (num(q.progress) / Math.max(1, num(q.target))) * 100)}%` }} /></div>
        </section>
      )}

      <div className="row between" style={{ margin: '22px 4px 10px' }}>
        <div className="section-title" style={{ margin: 0 }}>Games</div>
        <span className="small muted">{s.games_today > 0 ? 'Today’s +10 XP earned ✓ · play for fun' : '+10 XP for your first game today'}</span>
      </div>
      <div className="games" data-tour="games">
        {GAMES.map((g) => (
          <button key={g.k} className="game-tile" onClick={() => openCraving(g.k, true)}>
            <span className="gi">{g.icon}</span><b>{g.name}</b><span className="small muted">{g.sub}</span>
          </button>
        ))}
      </div>
      <button className="card row" style={{ width: '100%', textAlign: 'left', marginTop: 12 }} onClick={() => openCraving()}>
        <div className="avatar" style={{ background: 'var(--glow)' }}>🛡️</div>
        <div className="grow"><div style={{ fontWeight: 700 }}>Craving right now?</div><div className="small muted">3-minute mode: play, then decide. Beating it earns +10 more.</div></div>
        <span className="muted">›</span>
      </button>

      <div className="row between" style={{ margin: '22px 4px 10px' }}>
        <div className="section-title" style={{ margin: 0 }}>Duels</div>
        <button className="btn sm fire" onClick={() => setDuel(true)} data-tour="duel">+ Challenge</button>
      </div>
      <section className="card tight">
        <div className="list">
          {duels.length === 0 && <div className="muted small">No duels yet. Pick a friend and put XP on who smokes less.</div>}
          {duels.map((x) => {
            const a = who(x.challenger), b = who(x.opponent);
            return (
              <div key={x.id} style={{ flexWrap: 'wrap' }}>
                <div className="grow">
                  <div className="t"><Av v={a?.avatar} /> {a?.name} vs <Av v={b?.avatar} /> {b?.name}</div>
                  <div className="s">{x.stake} XP · {x.days} day{x.days > 1 ? 's' : ''} · {x.status === 'active' ? `${dateOnly(x.start_day!)}–${dateOnly(x.end_day!)}`
                    : x.status === 'done' ? (x.winner ? `${who(x.winner)?.name} won` : 'tie') : 'waiting for an answer'}</div>
                </div>
                {x.status === 'pending' && x.opponent === s.me.id && (
                  <div className="row"><button className="btn sm fire" onClick={async () => { const r = await act('bo_duel_respond', { p_id: x.id, p_accept: true }, 'Duel on! Starts tomorrow'); if (r !== undefined) play('go'); }}>Accept</button>
                    <button className="btn sm" onClick={() => act('bo_duel_respond', { p_id: x.id, p_accept: false }, 'Declined')}>Decline</button></div>
                )}
                {x.status === 'pending' && x.challenger === s.me.id && <button className="btn sm" onClick={() => act('bo_duel_cancel', { p_id: x.id }, 'Withdrawn')}>Withdraw</button>}
              </div>
            );
          })}
        </div>
      </section>

      {duel && <Sheet title="New duel" onClose={() => setDuel(false)}><DuelForm onDone={() => setDuel(false)} /></Sheet>}
    </>
  );
}
