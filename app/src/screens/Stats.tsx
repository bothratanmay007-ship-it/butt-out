import { useState } from 'react';
import { useApp } from '../ctx';
import { Sheet } from '../ui';
import { half, inr, dateOnly, play, XP_REASONS, level, isVape, pct } from '../lib';
import { DAY_HOURS, DOW, hourLabel, minsLabel, fmtGap, addDays, diffDays, type Analysis } from '../insights';

const longDate = (d: string) => new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function paceText(a: Analysis): { text: string; tone: 'good' | 'bad' | 'fire' | '' } {
  const p = a.pace;
  if (p.kind === 'zero') return { text: 'Zero this past week. Keep it there.', tone: 'good' };
  if (p.kind === 'early') return { text: 'Log for 5 days to see your projection', tone: '' };
  if (p.kind === 'flat') return { text: 'Not trending down yet', tone: 'bad' };
  if (!p.projected) return { text: '', tone: '' };
  if (p.kind === 'none') return { text: `At this pace: zero by ${dateOnly(p.projected)}`, tone: 'fire' };
  return p.kind === 'ahead'
    ? { text: `On pace: zero by ${dateOnly(p.projected)}${p.daysDiff < 0 ? `, ${-p.daysDiff} days early` : ''}`, tone: 'good' }
    : { text: `Behind: at this pace, zero by ${dateOnly(p.projected)} (${p.daysDiff} days late)`, tone: 'bad' };
}

function Bar({ pct, color }: { pct: number; color: string }) {
  return <div className="qbar"><i style={{ width: `${Math.max(2, Math.min(100, pct * 100))}%`, background: color }} /></div>;
}

// Home-screen tracker, like a weight-goal card: target date, how far along, and whether you're on pace.
export function QuitCard() {
  const { an, setTab, s } = useApp();
  const [editing, setEditing] = useState(false);
  if (!an) return null;
  const pt = paceText(an);
  return (
    <>
      <section className="card quit" data-tour="quit">
        {an.quit ? (
          <>
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div><div className="small muted">Quit by {longDate(an.quit.date)}</div>
                <div className="qbig">{an.quit.daysLeft}<span> days left</span></div></div>
              <button className="btn sm ghost" onClick={() => setEditing(true)}>Change</button>
            </div>
            <div className="qrow"><span>Cut from {isVape(s) ? `${pct(an.baseline)} of a vape` : half(an.baseline)} a day</span><b>{Math.round(an.cutPct * 100)}%</b></div>
            <Bar pct={an.cutPct} color="var(--glow)" />
            <div className="qrow"><span>Time to your date</span><b>{Math.round(an.quit.timePct * 100)}%</b></div>
            <Bar pct={an.quit.timePct} color="var(--ink2)" />
            <div className="row between" style={{ marginTop: 12, gap: 8 }}>
              {pt.text ? <span className={'pill ' + pt.tone} style={{ whiteSpace: 'normal' }}>{pt.text}</span> : <span />}
              <button className="small" style={{ color: 'var(--fire)', fontWeight: 700, flex: 'none' }} onClick={() => { setTab('stats'); window.scrollTo({ top: 0 }); }}>Trends ›</button>
            </div>
          </>
        ) : (
          <div className="row">
            <div className="grow"><b>Set your quit date</b><div className="small muted">A target day for zero. Track how far along you are and whether you’re on pace. +50 XP.</div></div>
            <button className="btn sm fire" onClick={() => setEditing(true)}>Set</button>
          </div>
        )}
      </section>
      {editing && <QuitSheet onClose={() => setEditing(false)} />}
    </>
  );
}

export function QuitSheet({ onClose }: { onClose: () => void }) {
  const { an, act, refresh, s } = useApp();
  const cur = an?.quit?.date ?? null;
  const [date, setDate] = useState(cur ?? addDays(s.today, 90));
  const later = cur && date > cur, earlier = cur && date < cur;
  return (
    <Sheet title={cur ? 'Change your quit date' : 'Set your quit date'} onClose={onClose}>
      <label className="field"><span>Zero by</span><input type="date" value={date} min={addDays(s.today, 1)} max={addDays(s.today, 730)} onChange={(e) => setDate(e.target.value)} /></label>
      <div className="chips" style={{ marginBottom: 12 }}>
        {[30, 60, 90, 180].map((n) => <button key={n} className={'chip' + (date === addDays(s.today, n) ? ' on' : '')} onClick={() => setDate(addDays(s.today, n))}>{n} days</button>)}
      </div>
      <div className="banner small">
        {!cur && <>The squad sees your date and how far along you are. Moving it earlier later on is free and earns XP; pushing it back costs 100 XP and the squad sees it.</>}
        {later && <>Pushing it back {diffDays(cur!, date)} days costs <b>100 XP</b> and posts to the squad feed.</>}
        {earlier && <>Pulling it in {diffDays(date, cur!)} days earns <b>+25 XP</b>.</>}
        {cur && !later && !earlier && <>That’s your current date.</>}
      </div>
      <button className="btn fire block" disabled={!date || date === cur} onClick={async () => {
        const r = await act<{ change: string; xp: number }>('bo_set_quit_date', { p_date: date });
        if (r === undefined) return;
        play(r.xp > 0 ? 'win' : 'tap');
        await refresh();
        onClose();
      }}>{!cur ? 'Set date · +50 XP' : later ? 'Push back · −100 XP' : 'Pull in · +25 XP'}</button>
    </Sheet>
  );
}

// ---------------------------------------------------------------- charts
const W = 340;

function TrendChart({ a, today }: { a: Analysis; today: string }) {
  const days = a.days.slice(-30);
  if (days.length < 2) return <div className="muted small">Your trend shows up after a couple of days of logging.</div>;
  const start = days[0].day;
  const end = a.quit ? (diffDays(today, a.quit.date) <= 90 ? a.quit.date : addDays(today, 90)) : today;
  const span = Math.max(1, diffDays(start, end));
  const H = 170, pl = 24, pr = 8, pt = 10, pb = 20;
  const maxY = Math.max(a.baseline, ...days.map((d) => Math.max(d.smoked, d.allowance))) * 1.1;
  const x = (d: string) => pl + (diffDays(start, d) / span) * (W - pl - pr);
  const y = (v: number) => pt + (1 - v / maxY) * (H - pt - pb);
  const avg = days.map((_d, i) => { const w = days.slice(Math.max(0, i - 6), i + 1); return w.reduce((s, z) => s + z.smoked, 0) / w.length; });
  const line = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const allowStep = days.map((d) => [x(d.day), y(d.allowance)] as [number, number]);
  const bw = Math.max(2, (W - pl - pr) / span * 0.6);
  const lastAvg = avg[avg.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Daily smokes, 7-day average and target line">
      {[0, 0.5, 1].map((f) => { const v = Math.round(maxY * f / 1.1); return <g key={f}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className="grid" /><text x={2} y={y(v) + 3} className="axis">{v}</text></g>; })}
      {days.map((d) => <rect key={d.day} x={x(d.day) - bw / 2} y={y(d.smoked)} width={bw} height={Math.max(0, y(0) - y(d.smoked))} rx={1.5} fill={d.smoked > d.allowance ? 'var(--bad)' : 'var(--fire)'} opacity={0.35} />)}
      <path d={line(allowStep)} fill="none" stroke="var(--ink2)" strokeWidth={1.2} strokeDasharray="1 3" strokeLinecap="round" />
      <path d={line(days.map((d, i) => [x(d.day), y(avg[i])]))} fill="none" stroke="var(--fire)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      {a.quit && <path d={line([[x(today), y(lastAvg)], [x(end), y(Math.max(0, lastAvg * (1 - diffDays(today, end) / Math.max(1, a.quit.daysLeft))))]])} fill="none" stroke="var(--good)" strokeWidth={1.8} strokeDasharray="5 4" />}
      {a.trend && a.trend.b < 0 && (() => {
        const z = Math.min(span - diffDays(start, today), Math.ceil(Math.max(0, a.trend.a) / -a.trend.b));
        const e = addDays(today, z);
        return <path d={line([[x(today), y(Math.max(0, a.trend.a))], [x(e), y(Math.max(0, a.trend.a + a.trend.b * z))]])} fill="none" stroke="var(--fire2)" strokeWidth={1.8} strokeDasharray="2 3" />;
      })()}
      <line x1={x(today)} x2={x(today)} y1={pt} y2={H - pb} stroke="var(--line)" />
      <text x={pl} y={H - 5} className="axis">{dateOnly(start)}</text>
      <text x={x(today)} y={H - 5} className="axis" textAnchor="middle">today</text>
      {end !== today && <text x={W - pr} y={H - 5} className="axis" textAnchor="end">{dateOnly(end)}</text>}
    </svg>
  );
}

function HoursChart({ hours }: { hours: number[] }) {
  const H = 110, max = Math.max(1, ...hours), bw = W / 24;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Smokes by hour of day">
      {DAY_HOURS.map((h, i) => { const v = hours[h], bh = (v / max) * (H - 22); return <rect key={h} x={i * bw + 1.5} y={H - 18 - bh} width={bw - 3} height={Math.max(1, bh)} rx={2} fill={v === max ? 'var(--fire)' : 'var(--fire2)'} opacity={v === max ? 1 : 0.55} />; })}
      {[0, 6, 12, 18].map((i) => <text key={i} x={i * bw + 2} y={H - 4} className="axis">{hourLabel(DAY_HOURS[i])}</text>)}
    </svg>
  );
}

function Heat({ heat }: { heat: number[][] }) {
  const max = Math.max(1, ...heat.flat()), cw = (W - 30) / 24, ch = 14;
  return (
    <svg viewBox={`0 0 ${W} ${7 * (ch + 2) + 16}`} className="chart" role="img" aria-label="Smokes by weekday and hour">
      {heat.map((row, d) => <g key={d}><text x={0} y={d * (ch + 2) + 11} className="axis">{DOW[d]}</text>
        {DAY_HOURS.map((h, i) => <rect key={h} x={30 + i * cw} y={d * (ch + 2)} width={cw - 1.5} height={ch} rx={2.5} fill="var(--fire)" opacity={row[h] ? 0.12 + 0.88 * (row[h] / max) : 0.05} />)}</g>)}
      {[0, 6, 12, 18].map((i) => <text key={i} x={30 + i * cw} y={7 * (ch + 2) + 12} className="axis">{hourLabel(DAY_HOURS[i])}</text>)}
    </svg>
  );
}

function Bars({ vals, labels, highlight }: { vals: number[]; labels: string[]; highlight?: 'max' | 'min' }) {
  const H = 100, max = Math.max(1, ...vals), bw = W / vals.length;
  const hi = highlight === 'max' ? vals.indexOf(Math.max(...vals)) : -1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img">
      {vals.map((v, i) => { const bh = (v / max) * (H - 34); return <g key={i}>
        <rect x={i * bw + bw * 0.2} y={H - 18 - bh} width={bw * 0.6} height={Math.max(1, bh)} rx={4} fill={i === hi ? 'var(--fire)' : 'var(--ink2)'} opacity={i === hi ? 1 : 0.4} />
        <text x={i * bw + bw / 2} y={H - 22 - bh} className="axis" textAnchor="middle">{v ? v.toFixed(1) : ''}</text>
        <text x={i * bw + bw / 2} y={H - 4} className="axis" textAnchor="middle">{labels[i]}</text></g>; })}
    </svg>
  );
}

function WeekBars({ week }: { week: Analysis['week'] }) {
  const H = 120, max = Math.max(1, ...week.map((d) => Math.max(d.smoked, d.allowance))), bw = W / Math.max(1, week.length);
  const y = (v: number) => 14 + (1 - v / max) * (H - 34);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Last 7 days against allowance">
      {week.map((d, i) => <g key={d.day}>
        <rect x={i * bw + bw * 0.22} y={y(d.smoked)} width={bw * 0.56} height={Math.max(1, y(0) - y(d.smoked))} rx={5} fill={d.smoked > d.allowance ? 'var(--bad)' : 'var(--good)'} opacity={0.85} />
        <line x1={i * bw + bw * 0.12} x2={i * bw + bw * 0.88} y1={y(d.allowance)} y2={y(d.allowance)} stroke="var(--ink)" strokeWidth={2} strokeLinecap="round" opacity={0.5} />
        <text x={i * bw + bw / 2} y={H - 4} className="axis" textAnchor="middle">{DOW[(new Date(d.day + 'T12:00:00Z').getUTCDay() + 6) % 7][0]}</text></g>)}
    </svg>
  );
}

function XpBars({ data }: { data: Analysis['xpDaily'] }) {
  const H = 90, max = Math.max(1, ...data.map((d) => Math.abs(d.amount))), bw = W / data.length, mid = H * 0.62;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="XP per day, last 30 days">
      <line x1={0} x2={W} y1={mid} y2={mid} className="grid" />
      {data.map((d, i) => { const h = (Math.abs(d.amount) / max) * (d.amount >= 0 ? mid - 6 : H - mid - 6); return <rect key={d.day} x={i * bw + 1} y={d.amount >= 0 ? mid - h : mid} width={bw - 2} height={Math.max(d.amount ? 1 : 0, h)} rx={1.5} fill={d.amount >= 0 ? 'var(--fire2)' : 'var(--bad)'} />; })}
    </svg>
  );
}

// ---------------------------------------------------------------- screen
export default function Stats() {
  const { an, s, setTab } = useApp();
  const [quitEdit, setQuitEdit] = useState(false);
  if (!an) return <><header className="top"><div><h1>Trends</h1></div></header><div className="card muted">Loading…</div></>;
  const lv = level(s.xp);
  const pt = paceText(an);
  const firstShift = an.firstCig && Number.isFinite(an.firstCig.before) ? Math.round(an.firstCig.now - an.firstCig.before) : null;
  return (
    <>
      <header className="top">
        <div><button className="small" style={{ color: 'var(--fire)', fontWeight: 700, marginBottom: 4 }} onClick={() => { setTab('today'); window.scrollTo({ top: 0 }); }}>‹ Today</button>
          <h1>Trends</h1><div className="sub">Your patterns, so you can plan around them</div></div>
      </header>

      {an.insights.length > 0 && (
        <section className="card" data-tour="insights">
          <h3>What your logs say</h3>
          <ul className="insights">{an.insights.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </section>
      )}

      <section className="card" data-tour="trendchart">
        <div className="row between"><h3 style={{ margin: 0 }}>Quit goal</h3>
          <button className="small" style={{ color: 'var(--fire)', fontWeight: 700 }} onClick={() => setQuitEdit(true)}>{an.quit ? 'Change' : 'Set'}</button></div>
        <div className="stats" style={{ marginTop: 10 }}>
          <div className="stat"><div className="v">{an.quit ? an.quit.daysLeft : '–'}</div><div className="k">days left</div></div>
          <div className="stat"><div className="v">{Number.isFinite(an.avg7) ? (isVape(s) ? pct(an.avg7) : an.avg7.toFixed(1)) : '–'}</div><div className="k">a day, last 7</div></div>
          <div className="stat"><div className="v">{Math.round(an.cutPct * 100)}%</div><div className="k">cut from {isVape(s) ? pct(an.baseline) : half(an.baseline)}</div></div>
        </div>
        {an.quit && <p className="small" style={{ margin: '0 2px 10px' }}>To hit zero by {longDate(an.quit.date)}, drop about <b>{an.quit.neededPerDay.toFixed(2)}</b> a day, every day.</p>}
        <TrendChart a={an} today={s.today} />
        <div className="legend"><span><i style={{ background: 'var(--fire)' }} />7-day average</span><span><i className="dash" style={{ borderColor: 'var(--good)' }} />Path to quit date</span>
          <span><i className="dash" style={{ borderColor: 'var(--fire2)' }} />Your current trend</span><span><i className="dot" />Allowance</span></div>
        {pt.text && <div style={{ marginTop: 10 }}><span className={'pill ' + pt.tone} style={{ whiteSpace: 'normal' }}>{pt.text}</span></div>}
      </section>

      {an.week.length > 0 && (
        <section className="card">
          <h3>Last 7 days</h3>
          <div className="row between small" style={{ marginBottom: 8 }}>
            <span><b>{half(an.weekSmoked)}</b> of {half(an.weekAllowance)} allowed</span>
            <span className={'pill ' + (an.weekSmoked <= an.weekAllowance ? 'good' : 'bad')}>{an.weekSmoked <= an.weekAllowance ? `${half(an.weekAllowance - an.weekSmoked)} under` : `${half(an.weekSmoked - an.weekAllowance)} over`}</span>
          </div>
          <WeekBars week={an.week} />
          <div className="small muted" style={{ marginTop: 6 }}>{an.weekUnder} of {an.week.length} days within allowance. The line on each bar is that day’s allowance.</div>
        </section>
      )}

      <section className="card">
        <h3>When you smoke</h3>
        {an.peak ? <p className="small" style={{ margin: '0 2px 10px' }}>Peak: <b>{hourLabel(an.peak.from)}–{hourLabel(an.peak.to)}</b>, {Math.round(an.peak.share * 100)}% of the last 8 weeks.</p>
          : <p className="small muted">Log a few more to see your pattern.</p>}
        <HoursChart hours={an.hours} />
        <div className="small muted" style={{ margin: '14px 2px 8px' }}>By day and hour</div>
        <Heat heat={an.heat} />
      </section>

      <section className="card">
        <h3>Day of the week</h3>
        <Bars vals={an.weekday} labels={DOW.map((d) => d[0])} highlight="max" />
        <div className="small muted">Average per day over the last 8 weeks.</div>
      </section>

      <section className="card">
        <h3>Habit strength</h3>
        <div className="stats" style={{ marginBottom: 6 }}>
          <div className="stat"><div className="v" style={{ fontSize: 18 }}>{an.firstCig ? minsLabel(an.firstCig.now) : '–'}</div><div className="k">first one, usually{firstShift ? ` (${firstShift > 0 ? '+' : ''}${firstShift}m)` : ''}</div></div>
          <div className="stat"><div className="v" style={{ fontSize: 18 }}>{an.gap ? fmtGap(an.gap.now) : '–'}</div><div className="k">typical gap</div></div>
          <div className="stat"><div className="v" style={{ fontSize: 18 }}>{an.gap ? fmtGap(an.gap.longest) : '–'}</div><div className="k">longest gap, 7 days</div></div>
        </div>
        <div className="small muted">A later first smoke and longer gaps mean the habit is loosening, even before the count drops.</div>
      </section>

      <section className="card">
        <h3>Cravings</h3>
        <div className="stats" style={{ marginBottom: 0 }}>
          <div className="stat"><div className="v">{an.cravings.beaten}/{an.cravings.total}</div><div className="k">beaten</div></div>
          <div className="stat"><div className="v">{an.cravings.last7}</div><div className="k">last 7 days</div></div>
          <div className="stat"><div className="v" style={{ fontSize: 18 }}>{an.cravings.peakHour !== null ? hourLabel(an.cravings.peakHour) : '–'}</div><div className="k">peak hour</div></div>
        </div>
      </section>

      <section className="card">
        <div className="row between"><h3 style={{ margin: 0 }}>Points</h3><span className="small muted">{lv.name} · {s.xp.toLocaleString('en-IN')} XP</span></div>
        <div className="small muted" style={{ margin: '8px 2px' }}>XP per day, last 30 days</div>
        <XpBars data={an.xpDaily} />
        <div className="list" style={{ marginTop: 8 }}>
          {an.xpByReason.slice(0, 8).map((r) => (
            <div key={r.reason} className="row between" style={{ padding: '6px 2px' }}><span>{XP_REASONS[r.reason] ?? r.reason}</span>
              <b style={{ color: r.amount < 0 ? 'var(--bad)' : undefined }}>{r.amount > 0 ? '+' : ''}{r.amount.toLocaleString('en-IN')}</b></div>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>Money</h3>
        <div className="stats" style={{ marginBottom: 0 }}>
          <div className="stat"><div className="v" style={{ fontSize: 18 }}>{inr(s.not_burned)}</div><div className="k">not burned</div></div>
          <div className="stat"><div className="v" style={{ fontSize: 18 }}>{inr(s.year_spend)}</div><div className="k">into hobbies</div></div>
          <div className="stat"><div className="v" style={{ fontSize: 18 }}>{an.bestDay ? half(an.bestDay.smoked) : '–'}</div><div className="k">best day{an.bestDay ? `, ${dateOnly(an.bestDay.day)}` : ''}</div></div>
        </div>
      </section>

      {quitEdit && <QuitSheet onClose={() => setQuitEdit(false)} />}
    </>
  );
}
