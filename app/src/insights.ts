// Turns raw history (bo_insights) into the numbers the quit tracker and Stats screen show.
import { num } from './lib';

export type QuitRow = { id: string; quit_date: string | null; quit_set_on: string | null; quit_first: string | null };
export type Raw = {
  today: string;
  quit: QuitRow[];
  scores?: { id: string; score: number }[];
  logs: { at: string; day: string; qty: number }[];
  ledger: { day: string; allowance: number; smoked: number; xp: number; confirmed: boolean }[];
  xp: { day: string; amount: number; reason: string }[];
  cravings: { at: string; beaten: boolean }[];
};

const DAY = 864e5;
export const addDays = (d: string, n: number) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * DAY).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / DAY);
const ist = (at: string) => new Date(new Date(at).getTime() + 5.5 * 3600e3);
export const istHour = (at: string) => ist(at).getUTCHours();
const istMin = (at: string) => { const d = ist(at); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const dow = (day: string) => (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7; // Mon=0
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const hourLabel = (h: number) => (h % 12 === 0 ? 12 : h % 12) + (h < 12 ? 'am' : 'pm');
// The app's day runs 4am → 4am, so charts start at 4am.
export const DAY_HOURS = Array.from({ length: 24 }, (_, i) => (i + 4) % 24);
const sinceFour = (m: number) => (m - 240 + 1440) % 1440;
export const minsLabel = (sf: number) => { const m = (sf + 240) % 1440; const h = Math.floor(m / 60); return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const median = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export type Pace = { kind: 'none' | 'early' | 'zero' | 'ahead' | 'behind' | 'flat'; projected: string | null; daysDiff: number };

export type Analysis = {
  baseline: number;
  days: { day: string; smoked: number; allowance: number }[]; // closed days, oldest → newest
  avg7: number; avgPrev7: number;
  cutPct: number; // 0..1 vs baseline (last 7 days)
  quit: { date: string; setOn: string; daysLeft: number; totalDays: number; timePct: number; neededPerDay: number } | null;
  pace: Pace;
  trend: { a: number; b: number; n: number } | null; // smoked ≈ a + b·x, x=0 is today
  hours: number[]; // qty per clock hour (0..23), last 8 weeks
  heat: number[][]; // [dow][hour]
  peak: { from: number; to: number; share: number } | null;
  weekday: number[]; // average per weekday
  firstCig: { now: number; before: number } | null; // minutes since 4am
  gap: { now: number; before: number; longest: number } | null; // minutes
  cravings: { total: number; beaten: number; peakHour: number | null; last7: number };
  xpByReason: { reason: string; amount: number }[];
  xpDaily: { day: string; amount: number }[]; // last 30 days
  week: { day: string; smoked: number; allowance: number }[]; // last 7 closed days
  weekSmoked: number; weekAllowance: number; weekUnder: number;
  bestDay: { day: string; smoked: number } | null;
  insights: string[];
};

export function analyse(raw: Raw, me: string, baseline: number, todaySmoked: number): Analysis {
  const today = raw.today;
  const days = raw.ledger.filter((d) => d.day < today).map((d) => ({ day: d.day, smoked: num(d.smoked), allowance: num(d.allowance) }));
  const last = (n: number, skip = 0) => days.slice(Math.max(0, days.length - n - skip), days.length - skip);
  const avg7 = mean(last(7).map((d) => d.smoked));
  const avgPrev7 = mean(last(7, 7).map((d) => d.smoked));
  const cur = Number.isFinite(avg7) ? avg7 : todaySmoked;
  const cutPct = Math.max(0, Math.min(1, (baseline - cur) / baseline));

  // Linear trend over the last 14 closed days (needs 5+).
  const tw = last(14);
  let trend: Analysis['trend'] = null;
  if (tw.length >= 5) {
    const xs = tw.map((d) => -diffDays(d.day, today)), ys = tw.map((d) => d.smoked);
    const mx = mean(xs), my = mean(ys);
    const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    const b = sxx ? xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx : 0;
    trend = { a: my - b * mx, b, n: tw.length };
  }

  const q = raw.quit.find((r) => r.id === me);
  let quit: Analysis['quit'] = null;
  if (q?.quit_date) {
    const setOn = q.quit_set_on ?? today;
    const totalDays = Math.max(1, diffDays(setOn, q.quit_date));
    const daysLeft = Math.max(0, diffDays(today, q.quit_date));
    quit = { date: q.quit_date, setOn, daysLeft, totalDays, timePct: Math.min(1, Math.max(0, (totalDays - daysLeft) / totalDays)), neededPerDay: daysLeft ? cur / daysLeft : cur };
  }

  let pace: Pace = { kind: 'none', projected: null, daysDiff: 0 };
  if (Number.isFinite(avg7) && avg7 === 0) pace = { kind: 'zero', projected: today, daysDiff: 0 };
  else if (!trend) pace = { kind: 'early', projected: null, daysDiff: 0 };
  else if (trend.b > -0.02) pace = { kind: 'flat', projected: null, daysDiff: 0 };
  else {
    const now = Math.max(0, trend.a);
    const projected = addDays(today, Math.ceil(now / -trend.b));
    const d = quit ? diffDays(quit.date, projected) : 0;
    pace = { kind: !quit ? 'none' : d <= 0 ? 'ahead' : 'behind', projected, daysDiff: d };
  }

  // When: last 8 weeks of logs.
  const recent = raw.logs.filter((l) => l.day >= addDays(today, -56));
  const hours = Array(24).fill(0) as number[];
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
  for (const l of recent) { const h = istHour(l.at); hours[h] += num(l.qty); heat[dow(l.day)][h] += num(l.qty); }
  const tot = hours.reduce((a, b) => a + b, 0);
  let peak: Analysis['peak'] = null;
  if (tot >= 5) {
    let best = -1, bi = 0;
    for (let i = 0; i < 24; i++) { const v = hours[i] + hours[(i + 1) % 24]; if (v > best) { best = v; bi = i; } }
    peak = { from: bi, to: (bi + 2) % 24, share: best / tot };
  }

  const wdSum = Array(7).fill(0) as number[], wdN = Array(7).fill(0) as number[];
  for (const d of last(56)) { wdSum[dow(d.day)] += d.smoked; wdN[dow(d.day)]++; }
  const weekday = wdSum.map((s, i) => (wdN[i] ? s / wdN[i] : 0));

  // First cig and gaps, by app day.
  const byDay = new Map<string, number[]>();
  for (const l of raw.logs) { const a = byDay.get(l.day) ?? []; a.push(sinceFour(istMin(l.at))); byDay.set(l.day, a); }
  const dayStats = (from: number, to: number) => {
    const first: number[] = [], gaps: number[] = []; let longest = 0;
    for (let i = from; i < to; i++) {
      const t = (byDay.get(addDays(today, -i)) ?? []).sort((a, b) => a - b);
      if (!t.length) continue;
      first.push(t[0]);
      for (let j = 1; j < t.length; j++) { gaps.push(t[j] - t[j - 1]); longest = Math.max(longest, t[j] - t[j - 1]); }
    }
    return { first: median(first), gap: median(gaps), longest };
  };
  const s1 = dayStats(1, 8), s0 = dayStats(8, 15);
  const firstCig = Number.isFinite(s1.first) ? { now: s1.first, before: s0.first } : null;
  const gap = Number.isFinite(s1.gap) ? { now: s1.gap, before: s0.gap, longest: s1.longest } : null;

  const ch = Array(24).fill(0) as number[];
  raw.cravings.forEach((c) => { ch[istHour(c.at)]++; });
  const cravings = {
    total: raw.cravings.length, beaten: raw.cravings.filter((c) => c.beaten).length,
    peakHour: raw.cravings.length >= 3 ? ch.indexOf(Math.max(...ch)) : null,
    last7: raw.cravings.filter((c) => ist(c.at).toISOString().slice(0, 10) >= addDays(today, -7)).length,
  };

  const xr = new Map<string, number>();
  raw.xp.forEach((x) => xr.set(x.reason, (xr.get(x.reason) ?? 0) + num(x.amount)));
  const xpByReason = [...xr.entries()].map(([reason, amount]) => ({ reason, amount })).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const xd = new Map<string, number>();
  raw.xp.filter((x) => x.day > addDays(today, -30)).forEach((x) => xd.set(x.day, (xd.get(x.day) ?? 0) + num(x.amount)));
  const xpDaily = Array.from({ length: 30 }, (_, i) => { const d = addDays(today, i - 29); return { day: d, amount: xd.get(d) ?? 0 }; });

  const week = last(7);
  const weekSmoked = week.reduce((a, d) => a + d.smoked, 0), weekAllowance = week.reduce((a, d) => a + d.allowance, 0);
  const weekUnder = week.filter((d) => d.smoked <= d.allowance).length;
  const bestDay = days.length ? days.reduce((b, d) => (d.smoked < b.smoked ? d : b)) : null;

  // Plain-language patterns, most useful first.
  const ins: string[] = [];
  if (peak && peak.share >= 0.2) ins.push(`${Math.round(peak.share * 100)}% of your smokes land between ${hourLabel(peak.from)} and ${hourLabel(peak.to)}. Plan something for that window: a walk, a call, a craving game.`);
  if (Number.isFinite(avg7) && Number.isFinite(avgPrev7) && avgPrev7 > 0) {
    const ch7 = (avg7 - avgPrev7) / avgPrev7;
    if (Math.abs(ch7) >= 0.05) ins.push(ch7 < 0 ? `Down ${Math.round(-ch7 * 100)}% on the week before (${avg7.toFixed(1)} a day vs ${avgPrev7.toFixed(1)}).` : `Up ${Math.round(ch7 * 100)}% on the week before (${avg7.toFixed(1)} a day vs ${avgPrev7.toFixed(1)}). Worth asking what changed.`);
  }
  const wdMax = Math.max(...weekday), wdMin = Math.min(...weekday.filter((x) => x > 0));
  if (wdMax > 0 && Number.isFinite(wdMin) && wdMax - wdMin >= 1) ins.push(`${DOW[weekday.indexOf(wdMax)]} is your heaviest day (${wdMax.toFixed(1)} on average); ${DOW[weekday.indexOf(wdMin)]} is your lightest (${wdMin.toFixed(1)}).`);
  if (firstCig && Number.isFinite(firstCig.before) && Math.abs(firstCig.now - firstCig.before) >= 15) {
    const d = Math.round(firstCig.now - firstCig.before);
    ins.push(d > 0 ? `Your first one of the day moved ${d} min later this week (around ${minsLabel(firstCig.now)}). Pushing it later is one of the best signs of a weaker habit.` : `Your first one of the day came ${-d} min earlier this week (around ${minsLabel(firstCig.now)}). Try holding it off by 15 minutes tomorrow.`);
  }
  if (gap && Number.isFinite(gap.before) && Math.abs(gap.now - gap.before) >= 15) ins.push(gap.now > gap.before ? `You’re going longer between smokes: about ${fmtGap(gap.now)} now vs ${fmtGap(gap.before)} last week.` : `Smokes are bunching closer: about ${fmtGap(gap.now)} apart now vs ${fmtGap(gap.before)} last week.`);
  if (cravings.total >= 3) ins.push(`You’ve beaten ${cravings.beaten} of ${cravings.total} cravings${cravings.peakHour !== null ? `, most often around ${hourLabel(cravings.peakHour)}` : ''}.`);
  if (pace.kind === 'flat' && quit) ins.push(`At your current level you won’t reach zero by your quit date. You need to drop about ${quit.neededPerDay.toFixed(2)} a day, every day, from here.`);

  return { baseline, days, avg7, avgPrev7, cutPct, quit, pace, trend, hours, heat, peak, weekday, firstCig, gap, cravings,
    xpByReason, xpDaily, week, weekSmoked, weekAllowance, weekUnder, bestDay, insights: ins };
}

export function fmtGap(m: number) { if (!Number.isFinite(m)) return '–'; const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h}h ${r}m` : `${r}m`; }
