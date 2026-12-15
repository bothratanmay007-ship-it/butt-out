import { useState } from 'react';
import { useApp } from '../ctx';
import { Ring, Sheet, Icons, hardRefresh, scrollTop } from '../ui';
import { QuitCard } from './Stats';
import JoinRequests from './JoinRequests';
import { VapeCheckinSheet } from './VapeCheckin';
import { half, inr, level, dec, num, clock, play, dateOnly, timeAgo, isVape, pct, amount } from '../lib';

export default function Today({ onBell }: { onBell: () => void }) {
  const { s, act, toast, openCraving, setTab, setPlansSeg } = useApp();
  const sessions = s.activities.filter((a) => a.today_session && !a.my_skips.includes(s.today)
    && a.people.some((p) => p.user_id === s.me.id && p.status === 'going'));
  const [why, setWhy] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [earlier, setEarlier] = useState(false);
  const [eQty, setEQty] = useState(1);
  const [eTime, setETime] = useState(() => new Date(Date.now() - 3600e3).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }));
  const [fix, setFix] = useState<{ day: string; allowance: number } | null>(null);
  const [fixN, setFixN] = useState(0);
  const [checkin, setCheckin] = useState<null | 'today' | 'yesterday'>(null);
  const vape = isVape(s);
  const yesterday = new Date(new Date(s.today + 'T00:00:00Z').getTime() - 864e5).toISOString().slice(0, 10);
  const unconfirmed = s.unconfirmed ?? [];
  async function logEarlier() {
    // The day runs 4am→4am: times before 4am belong to the night after today's date.
    const [h] = eTime.split(':').map(Number);
    const date = h < 4 ? new Date(new Date(s.today + 'T00:00:00Z').getTime() + 864e5).toISOString().slice(0, 10) : s.today;
    const at = new Date(`${date}T${eTime}:00+05:30`).toISOString();
    const ok = await act('bo_log_at', { p_qty: eQty, p_at: at }, `Logged ${half(eQty)} at ${clock(at)}`);
    if (ok !== undefined) { play('tap'); setEarlier(false); }
  }
  const allowance = num(s.calc.allowance);
  const smoked = s.logs_today.reduce((a, l) => a + num(l.qty), 0);
  const left = allowance - smoked;
  const over = left < 0;
  const lv = level(s.xp);
  const me = s.members.find((m) => m.id === s.me.id);
  const unread = s.notifications.filter((n) => !n.read).length;
  const renewals = s.subs.filter((x) => x.status === 'active' && x.decision === 'pending'
    && (new Date(x.period_end).getTime() - new Date(s.today).getTime()) / 864e5 <= 5);
  const invites = s.activities.filter((a) => !a.finalized && a.people.some((p) => p.user_id === s.me.id && p.status === 'invited'));
  const duelsWaiting = s.duels.filter((d) => d.status === 'pending' && d.opponent === s.me.id);

  async function log(q: number) {
    const id = await act<number>('bo_log', { p_qty: q, p_source: 'app' });
    if (id === undefined) return;
    const after = left - q;
    play(after < 0 ? 'low' : 'tap');
    toast(after < 0 ? `Logged ${half(q)} · ${half(-after)} over` : `Logged ${half(q)} · ${half(after)} left`,
      () => void act('bo_undo_log', { p_id: id }, 'Undone'));
  }

  const week = [...s.ledger].slice(0, 7).reverse();
  const maxW = Math.max(1, ...week.map((d) => Math.max(num(d.smoked), num(d.allowance))));

  return (
    <>
      <header className="top">
        <div>
          <h1>Today</h1>
          <div className="sub">Day {s.year.day_no} of 365 · {lv.name}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="iconbtn" data-tour="refresh" aria-label="Refresh" title="Refresh" onClick={() => void hardRefresh()} style={{ fontSize: 20, fontWeight: 700 }}>↻</button>
          <button className="iconbtn" aria-label="Notifications" onClick={onBell}>{Icons.bell}{unread > 0 && <span className="dot" />}</button>
        </div>
      </header>

      <JoinRequests />
      {unconfirmed.map((u) => (
        <div className="banner" key={u.day}>
          <b>{u.day === yesterday ? 'Nothing logged yesterday' : `Nothing logged on ${dateOnly(u.day)}`}</b>
          <div className="small muted" style={{ margin: '4px 0 10px' }}>Was it really a zero day? XP for that day waits until you confirm.</div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn sm fire" onClick={async () => { const xp = await act<number>('bo_confirm_day', { p_day: u.day, p_smoked: 0 }); if (xp !== undefined) { play('win'); toast(`Zero day confirmed · +${xp} XP`); } }}>Yes, zero</button>
            {u.day === yesterday && <button className="btn sm" onClick={() => { if (vape) { setCheckin('yesterday'); return; } setFix(u); setFixN(Math.max(1, Math.round(Number(u.allowance)))); }}>{vape ? 'Check in for last night' : 'No, I had some'}</button>}
          </div>
        </div>
      ))}
      {renewals.map((r) => (
        <div className="banner" key={r.id} data-tour="renewal">
          <div className="row between"><b>{r.title} renews {dateOnly(r.period_end)}</b><span className="pill fire">{inr(r.amount)}</span></div>
          <div className="small muted" style={{ margin: '4px 0 10px' }}>Keep it going? A renewal lowers your allowance again.</div>
          <div className="row"><button className="btn sm fire" onClick={() => act('bo_sub_decide', { p_id: r.id, p_decision: 'continue' }, 'Will renew')}>Continue</button>
            <button className="btn sm" onClick={() => act('bo_sub_decide', { p_id: r.id, p_decision: 'stop' }, 'Will end')}>Stop</button></div>
        </div>
      ))}
      {(invites.length > 0 || duelsWaiting.length > 0) && (
        <button className="banner row between" style={{ width: '100%', textAlign: 'left' }} onClick={() => setTab(invites.length ? 'plans' : 'squad')}>
          <b>{invites.length ? `${invites.length} plan invite${invites.length > 1 ? 's' : ''} waiting` : `${duelsWaiting.length} duel challenge waiting`}</b>
          <span className="muted">Open ›</span>
        </button>
      )}

      <section className="card" data-tour="ring">
        <div className="hero">
          <Ring value={smoked} max={allowance} over={over}>
            <div className="big">{amount(s, over ? -left : left)}</div>
            <div className="lbl">{over ? 'over today' : left === 0 ? (vape ? 'today’s all used' : 'that’s today’s last') : vape ? 'of a vape left today' : 'left today'}</div>
            <div className="lbl" style={{ marginTop: 2 }}>{amount(s, smoked)} of {amount(s, allowance)}</div>
          </Ring>
        </div>
        {vape ? (
          <>
            <button className="btn fire block" style={{ marginBottom: 10 }} onClick={() => setCheckin('today')}>{s.habit?.checked_today ? 'Check in again' : 'Check in: what’s your vape at?'}</button>
            <div className="small muted" style={{ textAlign: 'center', marginBottom: 6 }}>Your vape is at <b>{pct(num(s.habit?.level ?? 100))}</b>{s.habit?.checked_today ? ' · checked in today ✓' : ' · once a day is enough, ideally at night'}</div>
          </>
        ) : (
        <div className="logbtns" data-tour="log">
          <button className="btn fire" onClick={() => log(1)} aria-label="Log one">+1</button>
          <button className="btn" onClick={() => log(0.5)} aria-label="Log half" data-tour="loghalf">+½</button>
        </div>
        )}
        <div className="grid2">
          <button className="btn ghost sm" onClick={() => setWhy(true)} data-tour="why">Why {amount(s, allowance)} today?</button>
          {vape ? <span /> : <button className="btn ghost sm" onClick={() => setEarlier(true)} data-tour="earlier">Log one from earlier</button>}
        </div>
      </section>

      {s.week && (
        <section className="card weekcard" data-tour="week">
          <div className="row between"><b>This week</b><span className="small muted">Tue–Mon · {s.week.days_left} day{s.week.days_left === 1 ? '' : 's'} left</span></div>
          <div className="qrow" style={{ marginTop: 10 }}><span>{amount(s, Math.max(0, num(s.week.left)))} left of {amount(s, num(s.week.budget))}</span>
            <b style={{ color: num(s.week.left) < 0 ? 'var(--bad)' : undefined }}>{num(s.week.left) < 0 ? `${amount(s, -num(s.week.left))} over` : `${Math.round(100 * num(s.week.left) / Math.max(1, num(s.week.budget)))}%`}</b></div>
          <div className="qbar"><i style={{ width: `${Math.max(2, Math.min(100, 100 * Math.max(0, num(s.week.left)) / Math.max(1, num(s.week.budget))))}%`, background: num(s.week.left) < 0 ? 'var(--bad)' : 'var(--good)' }} /></div>
          <div className="small muted" style={{ marginTop: 8 }}>
            {num(s.week.flow) > 0.05 ? `+${dec(s.week.flow, 1)} added to each day left from what you saved. ` : num(s.week.flow) < -0.05 ? `${dec(s.week.flow, 1)} off each day left for going over. ` : ''}
            Tuesday, what’s left turns into up to <b>+500 XP</b>.</div>
        </section>
      )}

      <QuitCard />

      <div className="stats" data-tour="stats">
        <div className="stat"><div className="v">{me?.streak ?? 0}🔥</div><div className="k">day streak</div></div>
        <div className="stat"><div className="v">{s.xp_today >= 0 ? '+' : ''}{s.xp_today}</div><div className="k">XP today</div></div>
        <div className="stat"><div className="v">{inr(s.not_burned)}</div><div className="k">not burned</div></div>
      </div>

      {sessions.length > 0 && (
        <section className="card tight" data-tour="sessions">
          <div className="row between" style={{ padding: '12px 18px 2px' }}><h3 style={{ margin: 0 }}>Today’s routines</h3>
            <button className="small muted" onClick={() => { setPlansSeg('plans'); setTab('plans'); }}>All plans ›</button></div>
          <div className="list">
            {sessions.map((a) => {
              const done = a.done_today.includes(s.me.id);
              return (
                <div key={a.id}>
                  <span style={{ fontSize: 24 }}>{a.emoji}</span>
                  <div className="grow"><div className="t">{a.title}</div><div className="s">{clock(a.starts_at)}{a.streak ? ` · ${a.streak}🔥` : ''}</div></div>
                  {done ? <button className="btn sm good-btn" onClick={() => act('bo_undo_session', { p_aid: a.id, p_day: s.today }, 'Unticked')}>Done ✓</button>
                    : <button className="btn sm fire" onClick={async () => { const xp = await act<number>('bo_session_done', { p_aid: a.id, p_day: s.today }); if (xp !== undefined) { play(num(xp) > 0 ? 'coin' : 'tap'); toast(num(xp) > 0 ? `${a.emoji} Done · +${xp} XP` : `${a.emoji} Done`); } }}>Done</button>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card" data-tour="xp">
        <div className="row between" style={{ marginBottom: 8 }}>
          <b>{lv.name} · {s.xp.toLocaleString('en-IN')} XP</b>
          <span className="small muted">{lv.next ? `${lv.toNext.toLocaleString('en-IN')} to ${lv.next}` : 'Max level'}</span>
        </div>
        <div className="xpbar"><i style={{ width: `${lv.pct * 100}%` }} /></div>
      </section>

      <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => openCraving()} data-tour="craving">
        <div className="avatar" style={{ background: 'var(--glow)' }}>🛡️</div>
        <div className="grow"><div style={{ fontWeight: 700 }}>Beat a craving</div>
          <div className="small muted">3 minutes, a quick game. XP once a day. {s.cravings_today ? `${s.cravings_today} today` : ''}</div></div>
        <span className="muted">›</span>
      </button>

      {week.length > 0 && (
        <section className="card">
          <div className="row between"><h3 style={{ margin: 0 }}>Last {week.length} days</h3>
            <button className="small" style={{ color: 'var(--fire)', fontWeight: 700 }} onClick={() => { setTab('stats'); scrollTop(); }}>All trends ›</button></div>
          <div className="spark" aria-label="Smoked versus allowance, last days">
            {week.map((d) => (
              <i key={d.day} className={num(d.over) > 0 ? 'bad' : 'ok'} style={{ height: `${Math.max(6, (num(d.smoked) / maxW) * 100)}%` }}
                 title={`${dateOnly(d.day)}: ${half(d.smoked)} of ${half(d.allowance)}`} />
            ))}
          </div>
          <div className="row between small muted" style={{ marginTop: 6 }}><span>{dateOnly(week[0].day)}</span><span>{dateOnly(week[week.length - 1].day)}</span></div>
        </section>
      )}

      <section className="card tight">
        <div className="row between" style={{ padding: '10px 18px 4px' }}><h3 style={{ margin: 0 }}>Today’s log</h3><span className="small muted">tap a line to remove it</span></div>
        <div className="list">
          {s.logs_today.length === 0 && <div className="muted small">{vape ? 'No check-in yet today.' : 'Nothing logged yet today.'}</div>}
          {s.logs_today.map((l) => confirmId === l.id ? (
            <div key={l.id} className="confirm-row">
              <span className="grow"><span className="t">{l.source === 'vape' ? `Undo this check-in (${pct(l.qty)})?` : `Remove ${half(l.qty)} at ${clock(l.at)}?`}</span></span>
              <button className="btn sm" onClick={() => setConfirmId(null)}>Keep</button>
              <button className="btn sm danger" onClick={async () => { setConfirmId(null); await act(l.source === 'vape' ? 'bo_vape_undo' : 'bo_undo_log', l.source === 'vape' ? {} : { p_id: l.id }, 'Removed'); }}>Remove</button>
            </div>
          ) : (
            <button key={l.id} onClick={() => { if (l.source === 'vape' && l.id !== s.logs_today.find((x) => x.source === 'vape')?.id) { toast('Only your latest check-in can be undone'); return; } setConfirmId(l.id); }} style={{ width: '100%', textAlign: 'left' }} aria-label={`Remove ${amount(s, l.qty)} logged at ${clock(l.at)}`}>
              <span className="grow"><span className="t">{l.source === 'vape' ? `Used ${pct(l.qty)}` : half(l.qty)}</span> <span className="s">· {clock(l.at)} · {timeAgo(l.at)}</span></span>
              <span className="pill">{l.source === 'vape' ? 'Check-in' : l.source === 'shortcut' ? 'Shortcut' : l.source === 'android' ? 'Android' : 'App'}</span>
            </button>
          ))}
        </div>
      </section>

      {checkin && <VapeCheckinSheet yesterday={checkin === 'yesterday'} onClose={() => setCheckin(null)} />}
      {earlier && (
        <Sheet title="Log one from earlier" onClose={() => setEarlier(false)}>
          <div className="field"><span>How much</span><div className="chips">
            <button className={'chip' + (eQty === 1 ? ' on' : '')} onClick={() => setEQty(1)}>1</button>
            <button className={'chip' + (eQty === 0.5 ? ' on' : '')} onClick={() => setEQty(0.5)}>½</button></div></div>
          <label className="field"><span>At what time (today, which runs 4am to 4am)</span><input type="time" value={eTime} onChange={(e) => setETime(e.target.value)} /></label>
          <button className="btn fire block" onClick={logEarlier}>Log {half(eQty)} at {eTime}</button>
        </Sheet>
      )}

      {fix && (
        <Sheet title="What did you have yesterday?" onClose={() => setFix(null)}>
          <p className="small muted" style={{ marginTop: -6 }}>Yesterday’s allowance was {half(fix.allowance)}. Being honest keeps the numbers right for everyone.</p>
          <div className="stepper" style={{ justifyContent: 'center', margin: '14px 0 20px' }}>
            <button onClick={() => setFixN((n) => Math.max(0.5, n - 0.5))} aria-label="Less">−</button><b>{half(fixN)}</b>
            <button onClick={() => setFixN((n) => Math.min(100, n + 0.5))} aria-label="More">+</button></div>
          <button className="btn fire block" onClick={async () => { const xp = await act<number>('bo_confirm_day', { p_day: fix.day, p_smoked: fixN }); if (xp !== undefined) { setFix(null); toast(`Yesterday saved · ${num(xp) >= 0 ? '+' : ''}${xp} XP`); } }}>Save {half(fixN)} for yesterday</button>
        </Sheet>
      )}

      {why && (
        <Sheet title={`Why ${amount(s, allowance)} today`} onClose={() => setWhy(false)}>
          <div className="card math">
            <div className="r"><span>Your daily baseline</span><b>{dec(s.calc.baseline)}</b></div>
            <div className="r"><span>− Hobby spending ({inr(s.year_spend)} ÷ 365 ÷ {inr(s.year.price)})</span><b>−{dec(s.calc.spend_cut)}</b></div>
            <div className="r"><span>{num(s.calc.bonus) >= 0 ? '+ Spare from earlier this week, spread over the days left' : '− Over earlier this week, spread over the days left'}</span><b>{num(s.calc.bonus) >= 0 ? '+' : ''}{dec(s.calc.bonus)}</b></div>
            <div className="r total"><span>Exact</span><b>{dec(s.calc.raw)}</b></div>
            <div className="r total"><span>Rounded down to ½</span><b>{half(allowance)}</b></div>
          </div>
          <p className="small muted">Your week runs Tuesday to Monday. Today’s number is set at 4am: your daily share, plus or minus what you saved or overspent earlier this week, spread over the days left. A new hobby spend lowers it straight away. Every Tuesday, what’s left of last week’s budget turns into XP (up to +500).</p>
        </Sheet>
      )}
    </>
  );
}
