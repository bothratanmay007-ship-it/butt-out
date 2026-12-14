import { useState } from 'react';
import { useApp } from '../ctx';
import { Av } from '../ui';
import { inr, dayLabel, clock, num, dateOnly, repeatText, play, type Activity } from '../lib';
import Hobbies from './Hobbies';
import AddForm, { type AddKind } from './AddForm';

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function ics(a: Activity, skips: string[] = []) {
  const st = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const s0 = new Date(a.starts_at), e0 = new Date(s0.getTime() + a.duration_min * 60e3);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BO//Plans//EN', 'BEGIN:VEVENT', `UID:plan-${a.id}@bo`, `DTSTAMP:${st(new Date())}`,
    `DTSTART:${st(s0)}`, `DTEND:${st(e0)}`, `SUMMARY:${a.emoji} ${a.title}`];
  if (a.place) lines.push(`LOCATION:${a.place}`);
  if (a.description || a.attachments?.length) lines.push(`DESCRIPTION:${[a.description ?? '', ...(a.attachments ?? []).map((f) => `${f.name}: ${f.url}`)].filter(Boolean).join('\\n').replace(/[,;]/g, (c) => '\\' + c)}`);
  (a.attachments ?? []).forEach((f) => lines.push(`ATTACH:${f.url}`));
  if (a.repeat_freq !== 'none') {
    let r = `RRULE:FREQ=${a.repeat_freq.toUpperCase()};INTERVAL=${a.repeat_interval}`;
    if (a.repeat_freq === 'weekly' && a.repeat_days.length) r += `;BYDAY=${a.repeat_days.map((d) => BYDAY[d - 1]).join(',')}`;
    if (a.repeat_until) r += `;UNTIL=${a.repeat_until.replace(/-/g, '')}T182959Z`; else if (a.repeat_count) r += `;COUNT=${a.repeat_count}`;
    lines.push(r);
    const istMid = new Date(new Date(s0.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10) + 'T00:00:00+05:30').getTime();
    skips.forEach((d) => lines.push(`EXDATE:${st(new Date(new Date(d + 'T00:00:00+05:30').getTime() + (s0.getTime() - istMid)))}`));
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

export default function Plans() {
  const { s, act, who, plansSeg, setPlansSeg } = useApp();
  const [creating, setCreating] = useState<AddKind | null>(null);
  const me = s.me.id;
  const mine = (a: Activity) => a.people.find((p) => p.user_id === me);
  const going = (a: Activity) => mine(a)?.status === 'going';

  const routines = s.activities.filter((a) => a.repeat_freq !== 'none');
  const todays = s.activities.filter((a) => going(a) && a.today_session && !a.my_skips.includes(s.today));
  const missedYesterday = s.activities.filter((a) => going(a) && a.yesterday_session && !a.my_done.includes(addDays(s.today, -1)));
  const invites = s.activities.filter((a) => !a.finalized && mine(a)?.status === 'invited');
  const oneOffs = s.activities.filter((a) => a.repeat_freq === 'none' && !a.finalized && mine(a)?.status !== 'invited');
  const past = s.activities.filter((a) => a.repeat_freq === 'none' && a.finalized).reverse();

  async function done(a: Activity, day: string) {
    const xp = await act<number>('bo_session_done', { p_aid: a.id, p_day: day });
    if (xp !== undefined) { play(num(xp) > 0 ? 'coin' : 'tap'); }
  }

  function routineCard(a: Activity) {
    const m = mine(a);
    const next = a.upcoming.find((d) => d > s.today) ?? a.next_date;
    const nextSkipped = next ? a.my_skips.includes(next) : false;
    return (
      <section key={a.id} className="card routine">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="avatar" style={{ fontSize: 26 }}>{a.emoji}</div>
          <div className="grow">
            <div style={{ fontWeight: 700, fontSize: 17 }}>{a.title}</div>
            <div className="small muted">{a.all_day ? repeatText(a).replace(/ · \d{1,2}:\d{2}\s?[ap]m/i, ' · all day') : repeatText(a)}</div>
            <PlanExtras a={a} />
            <div className="small muted">{a.people.length > 1 ? `With ${a.people.filter((p) => p.user_id !== me && p.status === 'going').map((p) => who(p.user_id)?.name).join(', ') || 'no one yet'}` : 'Solo habit'} · {a.hobby_name}</div>
          </div>
          {a.streak > 0 && <span className="pill fire">{a.streak}🔥</span>}
        </div>
        {num(a.total_cost) > 0 && <div className="small muted" style={{ marginTop: 8 }}>{inr(a.total_cost)} a session, split {a.split_mode === 'equal' ? 'equally' : `by ${a.split_mode}`} among who goes · {who(a.paid_by)?.name} pays</div>}
        <div className="dates" style={{ margin: '12px 0' }}>
          {a.upcoming.slice(0, 4).map((d) => (
            <span key={d} className={'date' + (d === s.today ? ' today' : '') + (a.my_skips.includes(d) ? ' skipped' : '') + (a.my_done.includes(d) ? ' done' : '')}>
              {d === s.today ? 'Today' : dateOnly(d)}</span>
          ))}
        </div>
        {m?.status === 'invited' ? (
          <div className="row"><button className="btn sm fire" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'going' }, 'You’re in')}>Join</button>
            <button className="btn sm" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'declined' }, 'Declined')}>No thanks</button></div>
        ) : (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {going(a) && next && next !== s.today && (
              <button className="btn sm" onClick={() => act('bo_skip_session', { p_aid: a.id, p_day: next, p_skip: !nextSkipped }, nextSkipped ? 'Back in' : `Skipping ${dateOnly(next)}`)}>
                {nextSkipped ? `Undo skip ${dateOnly(next)}` : `Skip ${dateOnly(next)}`}</button>
            )}
            {going(a) && <a className="btn sm" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(ics(a, a.my_skips))}`} download={`routine-${a.id}.ics`}>Add to calendar</a>}
            {a.host_id === me ? <button className="btn sm ghost" onClick={() => act('bo_cancel_activity', { p_aid: a.id }, 'Routine ended')}>End routine</button>
              : going(a) && <button className="btn sm ghost" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'declined' }, 'Left the routine')}>Leave</button>}
          </div>
        )}
      </section>
    );
  }

  function planCard(a: Activity) {
    const m = mine(a);
    const host = who(a.host_id);
    const goingN = a.people.filter((p) => p.status === 'going').length;
    return (
      <section key={a.id} className="card">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="avatar" style={{ fontSize: 26 }}>{a.emoji}</div>
          <div className="grow">
            <div style={{ fontWeight: 700, fontSize: 17 }}>{a.title}</div>
            <div className="small muted">{a.repeat_freq !== 'none' ? repeatText(a) : `${dayLabel(a.starts_at)} · ${a.all_day ? 'All day' : `${clock(a.starts_at)}–${clock(new Date(new Date(a.starts_at).getTime() + a.duration_min * 60e3).toISOString())}`}`}</div>
            <PlanExtras a={a} />
            <div className="small muted">Hosted by {host?.name ?? '—'} · {a.hobby_name}</div>
          </div>
          {num(a.total_cost) > 0 && <span className="pill fire">{inr(a.total_cost)}{a.repeat_freq !== 'none' ? '/session' : ''}</span>}
        </div>
        <div className="chips" style={{ margin: '12px 0' }}>
          {a.people.map((p) => {
            const u = who(p.user_id);
            return <span key={p.user_id} className={'pill' + (p.status === 'going' ? ' good' : p.status === 'declined' ? ' bad' : '')}>
              <Av v={u?.avatar} /> {u?.name}{p.status === 'going' && num(p.share) > 0 && a.repeat_freq === 'none' ? ` · ${inr(p.share)}` : p.status === 'invited' ? ' · ?' : ''}</span>;
          })}
        </div>
        {num(a.total_cost) > 0 && a.repeat_freq === 'none' && <div className="small muted" style={{ marginBottom: 10 }}>{goingN} going · split {a.split_mode === 'equal' ? 'equally' : `by ${a.split_mode}`} · {who(a.paid_by)?.name} pays; shares count as each person’s hobby spend on the day</div>}
        {m?.status === 'going' && (a.today_session || a.yesterday_session) && (
          a.my_done.length > 0 ? <div className="pill good" style={{ marginBottom: 10 }}>Done ✓ · +40 XP</div>
            : <button className="btn fire block" style={{ marginBottom: 10 }} onClick={() => done(a, a.today_session ? s.today : addDays(s.today, -1))}>We did it · +40 XP</button>
        )}
        {!a.finalized && (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {m?.status === 'invited' && <>
              <button className="btn sm fire" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'going' }, 'You’re in')}>I’m in</button>
              <button className="btn sm" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'declined' }, 'Declined')}>Can’t make it</button></>}
            {m?.status === 'going' && a.host_id !== me && <button className="btn sm" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'declined' }, 'Dropped out')}>Drop out</button>}
            {m?.status === 'declined' && <button className="btn sm" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'going' }, 'You’re in')}>Join after all</button>}
            {m?.status === 'going' && <a className="btn sm" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(ics(a))}`} download={`plan-${a.id}.ics`}>Add to calendar</a>}
            {a.host_id === me && <button className="btn sm ghost" onClick={() => act('bo_cancel_activity', { p_aid: a.id }, 'Plan cancelled')}>Cancel plan</button>}
          </div>
        )}
      </section>
    );
  }

  return (
    <>
      <header className="top"><div><h1>Plans</h1><div className="sub">Your new hobbies: when and what they cost</div></div>
        <button className="btn sm fire" onClick={() => setCreating(plansSeg === 'hobbies' ? 'buy' : 'plan')} data-tour="newplan">+ Add</button></header>

      <div className="seg" role="tablist">
        <button className={plansSeg === 'plans' ? 'on' : ''} onClick={() => setPlansSeg('plans')}>📅 Calendar</button>
        <button className={plansSeg === 'hobbies' ? 'on' : ''} onClick={() => setPlansSeg('hobbies')}>₹ Money</button>
      </div>
      <p className="small muted" style={{ margin: '-6px 4px 14px' }}>{plansSeg === 'plans' ? 'What you’re doing and when: today’s routines, invites, upcoming plans.' : 'What you’ve spent on hobbies, your subscriptions, the goal jar and who owes whom.'}</p>

      {plansSeg === 'hobbies' ? <Hobbies /> : (
        <>
          {(todays.length > 0 || missedYesterday.length > 0) && (
            <section className="card tight" data-tour="sessions">
              <div style={{ padding: '12px 18px 2px' }}><h3 style={{ margin: 0 }}>Today · tick Done when it happens</h3></div>
              <div className="list">
                {todays.map((a) => {
                  const isDone = a.done_today.includes(me);
                  const others = a.done_today.filter((u) => u !== me);
                  return (
                    <div key={a.id}>
                      <span style={{ fontSize: 24 }}>{a.emoji}</span>
                      <div className="grow"><div className="t">{a.title}</div><div className="s">{clock(a.starts_at)} · {a.repeat_freq === 'none' ? '+40 XP' : '+15 XP'}{a.streak ? ` · ${a.streak}🔥 streak` : ''}{others.length ? <> · done: {others.map((u) => <Av key={u} v={who(u)?.avatar} size={16} />)}</> : null}</div></div>
                      {isDone ? <button className="btn sm good-btn" onClick={() => act('bo_undo_session', { p_aid: a.id, p_day: s.today }, 'Unticked')}>Done ✓</button>
                        : <button className="btn sm fire" onClick={() => done(a, s.today)}>Done</button>}
                    </div>
                  );
                })}
                {missedYesterday.map((a) => (
                  <div key={'y' + a.id}>
                    <span style={{ fontSize: 24, opacity: 0.6 }}>{a.emoji}</span>
                    <div className="grow"><div className="t">{a.title} · yesterday</div><div className="s">Did it but forgot to tick?</div></div>
                    <button className="btn sm" onClick={() => done(a, addDays(s.today, -1))}>Done</button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {invites.length > 0 && <><div className="section-title">Invites</div>{invites.map((a) => a.repeat_freq !== 'none' ? routineCard(a) : planCard(a))}</>}

          <div className="section-title">Routines</div>
          {routines.filter((a) => mine(a)?.status !== 'invited').length === 0 && (
            <div className="card muted">A routine is a plan that repeats: guitar every evening, badminton Mon/Wed/Fri, a monthly trek. Tap + Add, pick Plan and choose how often.</div>
          )}
          {routines.filter((a) => mine(a)?.status !== 'invited').map(routineCard)}

          <div className="section-title">One-off plans</div>
          {oneOffs.length === 0 && <div className="card muted">Nothing coming up. A class, a trek, a game night?</div>}
          {oneOffs.map(planCard)}
          {past.length > 0 && <><div className="section-title">Done</div>{past.slice(0, 6).map(planCard)}</>}
        </>
      )}

      {creating && <AddForm initial={creating} onClose={() => setCreating(null)} />}
    </>
  );
}

function addDays(d: string, n: number) {
  return new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
}


// Location (opens Maps), description and attachments, like a calendar event.
function PlanExtras({ a }: { a: Activity }) {
  const maps = (q: string) => /iPhone|iPad|Mac/i.test(navigator.userAgent) ? `https://maps.apple.com/?q=${encodeURIComponent(q)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  if (!a.place && !a.description && !a.attachments?.length) return null;
  return (
    <div className="plan-extras">
      {a.place && <a className="pe-row" href={maps(a.place)} target="_blank" rel="noreferrer">📍 <span className="pe-link">{a.place}</span></a>}
      {a.description && <div className="pe-row pe-desc">📝 <span>{a.description}</span></div>}
      {(a.attachments ?? []).map((f, i) => (
        <a key={i} className="pe-row" href={f.url} target="_blank" rel="noreferrer">{f.kind === 'link' ? '🔗' : f.mime?.startsWith('image/') ? '🖼️' : '📄'} <span className="pe-link">{f.name}</span></a>
      ))}
    </div>
  );
}
