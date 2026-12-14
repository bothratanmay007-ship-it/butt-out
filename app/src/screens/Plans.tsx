import { useMemo, useState } from 'react';
import { useApp } from '../ctx';
import { Sheet, HOBBY_EMOJIS, Av } from '../ui';
import { inr, dayLabel, clock, num, dateOnly, repeatText, play, WEEKDAYS, type Activity } from '../lib';
import Hobbies from './Hobbies';

type Split = 'equal' | 'exact' | 'percent' | 'shares';
type Freq = 'none' | 'daily' | 'weekly' | 'monthly';
const SPLITS: { k: Split; label: string; hint: string }[] = [
  { k: 'equal', label: 'Equally', hint: 'Total ÷ everyone going' },
  { k: 'exact', label: 'Exact ₹', hint: 'Set each person’s amount' },
  { k: 'percent', label: 'By %', hint: 'Percentages should add to 100' },
  { k: 'shares', label: 'By shares', hint: 'e.g. 2 shares vs 1' },
];
const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function ics(a: Activity, skips: string[] = []) {
  const st = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const s0 = new Date(a.starts_at), e0 = new Date(s0.getTime() + a.duration_min * 60e3);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BO//Plans//EN', 'BEGIN:VEVENT', `UID:plan-${a.id}@bo`, `DTSTAMP:${st(new Date())}`,
    `DTSTART:${st(s0)}`, `DTEND:${st(e0)}`, `SUMMARY:${a.emoji} ${a.title}`];
  if (a.place) lines.push(`LOCATION:${a.place}`);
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
  const [creating, setCreating] = useState(false);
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
            <div className="small muted">{repeatText(a)}{a.place ? ` · ${a.place}` : ''}</div>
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
            <div className="small muted">{a.repeat_freq !== 'none' ? repeatText(a) : `${dayLabel(a.starts_at)} · ${clock(a.starts_at)}`}{a.place ? ` · ${a.place}` : ''}</div>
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
      <header className="top"><div><h1>Plans</h1><div className="sub">New hobbies, routines and outings</div></div>
        <button className="btn sm fire" onClick={() => { setPlansSeg('plans'); setCreating(true); }} data-tour="newplan">+ Plan</button></header>

      <div className="seg" role="tablist">
        <button className={plansSeg === 'plans' ? 'on' : ''} onClick={() => setPlansSeg('plans')}>Plans and routines</button>
        <button className={plansSeg === 'hobbies' ? 'on' : ''} onClick={() => setPlansSeg('hobbies')}>Hobbies and money</button>
      </div>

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
            <div className="card muted">A routine is a plan that repeats: guitar every evening, badminton Mon/Wed/Fri, a monthly trek. Tap + Plan and choose how often.</div>
          )}
          {routines.filter((a) => mine(a)?.status !== 'invited').map(routineCard)}

          <div className="section-title">One-off plans</div>
          {oneOffs.length === 0 && <div className="card muted">Nothing coming up. A class, a trek, a game night?</div>}
          {oneOffs.map(planCard)}
          {past.length > 0 && <><div className="section-title">Done</div>{past.slice(0, 6).map(planCard)}</>}
        </>
      )}

      {creating && <CreatePlan onClose={() => setCreating(false)} />}
    </>
  );
}

function addDays(d: string, n: number) {
  return new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
}

function CreatePlan({ onClose }: { onClose: () => void }) {
  const { s, act } = useApp();
  const others = s.members.filter((m) => m.id !== s.me.id);
  const tomorrow = useMemo(() => {
    const d = new Date(Date.now() + 864e5); d.setMinutes(0, 0, 0); d.setHours(18);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:00`;
  }, []);
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🎸');
  const [hobby, setHobby] = useState('');
  const [when, setWhen] = useState(tomorrow);
  const [dur, setDur] = useState(60);
  const [place, setPlace] = useState('');
  const [freq, setFreq] = useState<Freq>('none');
  const [interval, setInterval] = useState(1);
  const startDow = ((new Date(when).getDay() + 6) % 7) + 1;
  const [days, setDays] = useState<number[]>([]);
  const [ends, setEnds] = useState<'never' | 'on' | 'after'>('never');
  const [until, setUntil] = useState('');
  const [count, setCount] = useState(10);
  const [cost, setCost] = useState('');
  const [split, setSplit] = useState<Split>('equal');
  const [invited, setInvited] = useState<string[]>([]);
  const [vals, setVals] = useState<Record<string, string>>({});
  const total = Number(cost) || 0;
  const people = [s.me.id, ...invited];
  const sum = people.reduce((a, id) => a + (Number(vals[id]) || (split === 'shares' ? 1 : 0)), 0);
  const splitOk = total === 0 || split === 'equal' || split === 'shares' || (split === 'exact' ? Math.abs(sum - total) < 1 : Math.abs(sum - 100) < 0.5);
  const activeDays = days.length ? days : [startDow];
  const unit = freq === 'daily' ? 'day' : freq === 'weekly' ? 'week' : 'month';
  const startIso = new Date(when).toISOString();
  const summary = freq === 'none' ? '' : repeatText({ repeat_freq: freq, repeat_interval: interval, repeat_days: freq === 'weekly' ? activeDays : [],
    repeat_until: ends === 'on' && until ? until : null, repeat_count: ends === 'after' ? count : null, starts_at: startIso });

  async function save() {
    const sv: Record<string, number> = {};
    if (split !== 'equal') people.forEach((id) => { const v = Number(vals[id]); if (v > 0) sv[id] = v; });
    const ok = await act('bo_create_plan', {
      p_title: title.trim(), p_emoji: emoji, p_hobby: (hobby || title).trim(), p_starts_at: startIso,
      p_duration: dur, p_place: place, p_total: total, p_split: split, p_invitees: invited, p_split_values: sv,
      p_repeat_freq: freq, p_repeat_interval: interval, p_repeat_days: freq === 'weekly' ? activeDays : [],
      p_repeat_until: freq !== 'none' && ends === 'on' && until ? until : null, p_repeat_count: freq !== 'none' && ends === 'after' ? count : null,
    }, invited.length ? 'Created · invites sent' : 'Created');
    if (ok !== undefined) onClose();
  }

  return (
    <Sheet title="New plan" onClose={onClose}>
      <label className="field"><span>What</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Guitar practice" maxLength={60} /></label>
      <div className="field"><span>Icon</span><div className="emojis">{HOBBY_EMOJIS.map((x) => <button key={x} className={emoji === x ? 'on' : ''} onClick={() => setEmoji(x)}>{x}</button>)}</div></div>
      <label className="field"><span>Hobby it counts towards (new hobbies only)</span><input value={hobby} onChange={(e) => setHobby(e.target.value)} placeholder={title || 'Guitar'} maxLength={40} list="hob" />
        <datalist id="hob">{s.hobbies.map((h) => <option key={h.id} value={h.name} />)}</datalist></label>
      <div className="grid2">
        <label className="field"><span>{freq === 'none' ? 'When' : 'First session'}</span><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <label className="field"><span>How long</span><select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
          {[15, 30, 45, 60, 90, 120, 180, 240, 360, 480].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>)}</select></label>
      </div>

      <div className="card">
        <h3>Repeat</h3>
        <div className="chips" style={{ marginBottom: 10 }}>
          {(['none', 'daily', 'weekly', 'monthly'] as Freq[]).map((f) => (
            <button key={f} className={'chip' + (freq === f ? ' on' : '')} onClick={() => { setFreq(f); setInterval(1); }}>
              {f === 'none' ? 'Once' : f === 'daily' ? 'Daily' : f === 'weekly' ? 'Weekly' : 'Monthly'}</button>
          ))}
        </div>
        {freq !== 'none' && (
          <>
            <div className="row" style={{ marginBottom: 10 }}>
              <span className="grow small">Every</span>
              <div className="stepper"><button onClick={() => setInterval((n) => Math.max(1, n - 1))} aria-label="Less often">−</button>
                <b style={{ fontSize: 20, minWidth: 40 }}>{interval}</b>
                <button onClick={() => setInterval((n) => Math.min(52, n + 1))} aria-label="More apart">+</button></div>
              <span className="small" style={{ minWidth: 56 }}>{unit}{interval > 1 ? 's' : ''}</span>
            </div>
            {freq === 'weekly' && (
              <div className="weekdays" style={{ marginBottom: 10 }}>
                {WEEKDAYS.map((w, i) => (
                  <button key={w} className={activeDays.includes(i + 1) ? 'on' : ''} aria-label={w}
                    onClick={() => setDays(() => { const cur = activeDays; const n = cur.includes(i + 1) ? cur.filter((x) => x !== i + 1) : [...cur, i + 1]; return n.length ? n.sort() : cur; })}>
                    {w[0]}</button>
                ))}
              </div>
            )}
            <div className="field" style={{ marginBottom: 8 }}><span>Ends</span><div className="chips">
              <button className={'chip' + (ends === 'never' ? ' on' : '')} onClick={() => setEnds('never')}>Never</button>
              <button className={'chip' + (ends === 'on' ? ' on' : '')} onClick={() => setEnds('on')}>On a date</button>
              <button className={'chip' + (ends === 'after' ? ' on' : '')} onClick={() => setEnds('after')}>After</button></div></div>
            {ends === 'on' && <label className="field"><span>Last day</span><input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>}
            {ends === 'after' && (
              <div className="row" style={{ marginBottom: 8 }}><div className="stepper"><button onClick={() => setCount((n) => Math.max(1, n - 1))} aria-label="Fewer">−</button>
                <b style={{ fontSize: 20, minWidth: 40 }}>{count}</b><button onClick={() => setCount((n) => Math.min(1000, n + 1))} aria-label="More">+</button></div>
                <span className="small">sessions</span></div>
            )}
            <div className="banner small" style={{ margin: 0 }}>{summary}</div>
          </>
        )}
      </div>

      <label className="field"><span>Where (optional)</span><input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Clay Studio" maxLength={80} /></label>
      <div className="field"><span>Who’s in</span><div className="chips">
        {others.length === 0 && <span className="small muted">Just you for now. Invite friends to the squad to add them.</span>}
        {others.map((m) => <button key={m.id} className={'chip' + (invited.includes(m.id) ? ' on' : '')}
          onClick={() => setInvited((v) => v.includes(m.id) ? v.filter((x) => x !== m.id) : [...v, m.id])}><Av v={m.avatar} /> {m.name}</button>)}</div>
        {others.length > 0 && <div className="small muted" style={{ margin: '6px 4px 0' }}>{invited.length === 0 ? 'Nobody picked: a solo habit.' : `${invited.length} invited. They get one invite for the whole ${freq === 'none' ? 'plan' : 'routine'}.`}</div>}
      </div>
      <label className="field"><span>{freq === 'none' ? 'Total cost, you pay (₹, 0 if free)' : 'Cost per session, you pay (₹, 0 if free)'}</span>
        <input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="0" /></label>
      {total > 0 && (
        <div className="card">
          <h3>Split</h3>
          <div className="chips" style={{ marginBottom: 10 }}>{SPLITS.map((x) => <button key={x.k} className={'chip' + (split === x.k ? ' on' : '')} onClick={() => setSplit(x.k)}>{x.label}</button>)}</div>
          <div className="small muted" style={{ marginBottom: 8 }}>{SPLITS.find((x) => x.k === split)!.hint}. Only people who go are charged{freq !== 'none' ? ', session by session' : ''}.</div>
          {split !== 'equal' && people.map((id) => {
            const m = s.members.find((x) => x.id === id);
            return <div key={id} className="row" style={{ marginBottom: 8 }}><span className="grow"><Av v={m?.avatar} /> {m?.name}</span>
              <input style={{ width: 110, height: 40, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--card)', padding: '0 10px' }}
                inputMode="decimal" placeholder={split === 'shares' ? '1' : split === 'percent' ? '%' : '₹'} value={vals[id] ?? ''}
                onChange={(e) => setVals({ ...vals, [id]: e.target.value.replace(/[^0-9.]/g, '') })} /></div>;
          })}
          {split === 'equal' && <div className="small">≈ {inr(total / Math.max(1, people.length))} each{freq !== 'none' ? ' per session' : ''} if everyone comes</div>}
          {!splitOk && <div className="small" style={{ color: 'var(--bad)' }}>{split === 'exact' ? `Amounts add to ${inr(sum)}, not ${inr(total)}` : `Percentages add to ${sum}%, not 100%`}</div>}
        </div>
      )}
      <button className="btn fire block" disabled={!title.trim() || !splitOk || (freq !== 'none' && ends === 'on' && !until)} onClick={save}>
        {freq === 'none' ? (invited.length ? 'Create and invite' : 'Create plan') : (invited.length ? 'Create routine and invite' : 'Create routine')}</button>
    </Sheet>
  );
}
