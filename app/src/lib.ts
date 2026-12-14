// Types, formatting, levels, badges, sound.
export type Member = {
  id: string; name: string; avatar: string; is_admin: boolean; joined_at: string; xp: number; streak: number;
  baseline: number; cut_pct: number | null; today_allowance: number | null; today_smoked: number; badges: string[];
  last_log: string | null;
};
export type Ledger = {
  day: string; year_id: number; baseline: number; spend_cut: number; payback: number; bonus: number; carry_in: number;
  raw: number; allowance: number; carry: number; smoked: number; over: number; under: number; xp: number; confirmed?: boolean;
};
export type Person = { user_id: string; status: 'invited' | 'going' | 'declined'; share: number; split_value: number | null };
export type Activity = {
  id: number; host_id: string; title: string; emoji: string; hobby_name: string; starts_at: string; duration_min: number;
  place: string | null; total_cost: number; split_mode: 'equal' | 'exact' | 'percent' | 'shares'; paid_by: string;
  finalized: boolean; cancelled: boolean; people: Person[];
  repeat_freq: 'none' | 'daily' | 'weekly' | 'monthly'; repeat_interval: number; repeat_days: number[];
  repeat_until: string | null; repeat_count: number | null;
  next_date: string | null; today_session: boolean; yesterday_session: boolean; upcoming: string[];
  my_done: string[]; my_skips: string[]; done_today: string[]; streak: number; sessions_done: number;
  description?: string | null; all_day?: boolean; attachments?: Attachment[];
};
export type Attachment = { name: string; url: string; kind: 'file' | 'link'; mime?: string };
export type Daily = { kind: string; title: string; progress: number; goal: number; ready: boolean; claimed: boolean };
export type Sub = {
  id: number; hobby_id: number; title: string; amount: number; period: 'month' | 'year'; started_on: string; period_end: string;
  decision: 'pending' | 'continue' | 'stop'; status: 'active' | 'ended';
};
export type Duel = {
  id: number; challenger: string; opponent: string; stake: number; days: number; start_day: string | null; end_day: string | null;
  status: 'pending' | 'active' | 'declined' | 'done' | 'cancelled'; winner: string | null; c_ratio: number | null; o_ratio: number | null;
};
export type Notif = { id: number; at: string; kind: string; text: string; data: Record<string, unknown>; read: boolean };
export type FeedItem = { id: number; user_id: string | null; at: string; kind: string; text: string; data: Record<string, unknown> };
export type State = {
  member: true; today: string; now: string;
  me: { id: string; name: string; avatar: string; is_admin: boolean; sound: boolean; tutorial_done: boolean;
        goal_name: string | null; goal_amount: number | null; joined_at: string };
  invite_code: string;
  year: { year_no: number; start_date: string; end_date: string; baseline: number; price: number; day_no: number; price_editable: boolean };
  calc: { allowance: number; raw: number; spend_cut: number; payback: number; bonus: number; carry_in: number; baseline: number };
  logs_today: { id: number; at: string; qty: number; source: string }[];
  ledger: Ledger[]; last_close: Ledger | null;
  xp: number; xp_today: number; xp_log: { at: string; amount: number; reason: string }[];
  not_burned: number; year_spend: number;
  members: Member[]; feed: FeedItem[];
  hobbies: { id: number; name: string; emoji: string; created_at: string; spent: number }[];
  expenses: { id: number; hobby_id: number; amount: number; spent_on: string; kind: string; note: string | null }[];
  subs: Sub[]; activities: Activity[];
  balances: { user_id: string; amount: number }[];
  settlements: { id: number; from_user: string; to_user: string; amount: number; created_at: string; confirmed: boolean }[];
  duels: Duel[];
  quest: { week_start: string; title: string; kind: string; target: number; progress: number } | null;
  cravings_today: number; games_today: number; daily: Daily; notifications: Notif[];
  unconfirmed?: { day: string; allowance: number }[];
  habit?: { kind: 'cig' | 'vape'; level: number | null; level_at: string | null; checked_today: boolean };
};
export type Gate = { member: false; today: string; has_members: boolean };

export const num = (v: unknown) => Number(v ?? 0);
export const half = (n: number) => {
  const v = Math.round(num(n) * 2) / 2;
  return Number.isInteger(v) ? String(v) : `${Math.floor(v) || ''}½`.replace(/^½$/, '½');
};
export const inr = (n: number) => '₹' + Math.round(num(n)).toLocaleString('en-IN');
export const dec = (n: number, d = 2) => num(n).toFixed(d);
// Vape mode: amounts are % of a disposable instead of cigarettes.
export const isVape = (s: { habit?: { kind: string } }) => s.habit?.kind === 'vape';
export const pct = (n: number) => `${Math.round(num(n) * 2) / 2}%`;
export const amount = (s: { habit?: { kind: string } }, n: number) => (isVape(s) ? pct(n) : half(n));
export const unitDay = (s: { habit?: { kind: string } }) => (isVape(s) ? 'of a vape a day' : 'cigs a day');

export const LEVELS = [
  { name: 'Ember', at: 0 }, { name: 'Spark', at: 500 }, { name: 'Flame', at: 1500 },
  { name: 'Blaze', at: 4000 }, { name: 'Firebird', at: 9000 }, { name: 'Phoenix', at: 20000 },
];
export function level(xp: number) {
  let i = 0;
  LEVELS.forEach((l, k) => { if (xp >= l.at) i = k; });
  const cur = LEVELS[i], next = LEVELS[i + 1];
  const pct = next ? Math.max(0, Math.min(1, (xp - cur.at) / (next.at - cur.at))) : 1;
  return { index: i, name: cur.name, next: next?.name ?? null, toNext: next ? next.at - xp : 0, pct };
}

export const BADGES: Record<string, { label: string; icon: string; how: string }> = {
  first_clean: { label: 'First Clean Day', icon: '🌅', how: 'Finish a day within your allowance' },
  zero_day: { label: 'Zero Day', icon: '🕊️', how: 'A whole day with none' },
  streak_7: { label: 'Week of Fire', icon: '🔥', how: '7 clean days in a row' },
  streak_30: { label: 'Month of Fire', icon: '☄️', how: '30 clean days in a row' },
  first_hobby: { label: 'New Hobby', icon: '🎨', how: 'Spend on your first new hobby' },
  five_hobbies: { label: 'Renaissance', icon: '🧭', how: 'Spend on 5 new hobbies' },
  social: { label: 'Squad Goals', icon: '🤝', how: 'Go to 3 group plans' },
  craving_10: { label: 'Craving Crusher', icon: '🛡️', how: 'Beat a craving on 10 different days' },
  duel_winner: { label: 'Duelist', icon: '⚔️', how: 'Win a duel' },
  halfway: { label: 'Halfway There', icon: '🏔️', how: 'Allowance at half your start' },
  saver_10k: { label: '₹10k Not Burned', icon: '💰', how: '₹10,000 not burned' },
};

export const XP_REASONS: Record<string, string> = {
  under: 'Under allowance', over: 'Over allowance', clean_day: 'Clean day', streak: 'Streak bonus', new_hobby: 'New hobby',
  game: 'Mini-game', craving: 'Beat a craving', activity: 'Group plan', badge: 'Badge', duel_win: 'Duel won',
  duel_loss: 'Duel lost', quest: 'Weekly quest', session: 'Routine session', habit_streak: 'Routine streak', daily: 'Daily challenge',
  quit_set: 'Set a quit date', quit_earlier: 'Pulled quit date in', quit_later: 'Pushed quit date back',
};

export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
export const dateOnly = (d: string) =>
  new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 864e5);

// --- tiny sound kit (WebAudio; no files) ---
let ctx: AudioContext | null = null;
export let soundOn = true;
export const setSound = (on: boolean) => { soundOn = on; };
function tone(f: number, t0: number, dur: number, type: OscillatorType = 'sine', vol = 0.12) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, ctx.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + t0); o.stop(ctx.currentTime + t0 + dur + 0.02);
}
export function play(kind: 'tap' | 'coin' | 'level' | 'low' | 'win') {
  if (!soundOn) return;
  try {
    ctx = ctx ?? new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    if (kind === 'tap') tone(660, 0, 0.08, 'triangle', 0.08);
    if (kind === 'coin') { tone(988, 0, 0.08, 'square', 0.05); tone(1319, 0.08, 0.18, 'square', 0.05); }
    if (kind === 'low') tone(180, 0, 0.25, 'sine', 0.12);
    if (kind === 'win') [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.2, 'triangle', 0.08));
    if (kind === 'level') [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.32, 'triangle', 0.09));
  } catch { /* audio unavailable */ }
  try { navigator.vibrate?.(kind === 'low' ? [40, 40, 40] : 18); } catch { /* no vibration */ }
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ord = (n: number) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
export function repeatText(a: Pick<Activity, 'repeat_freq' | 'repeat_interval' | 'repeat_days' | 'repeat_until' | 'repeat_count' | 'starts_at'>) {
  const t = clock(a.starts_at);
  const n = a.repeat_interval || 1;
  const start = new Date(new Date(a.starts_at).getTime() + 5.5 * 3600e3);
  let base = '';
  if (a.repeat_freq === 'none') return `${dayLabel(a.starts_at)} · ${t}`;
  if (a.repeat_freq === 'daily') base = n === 1 ? 'Every day' : `Every ${n} days`;
  if (a.repeat_freq === 'weekly') {
    const days = (a.repeat_days?.length ? a.repeat_days : [((start.getUTCDay() + 6) % 7) + 1]).map((d) => WEEKDAYS[d - 1]);
    base = `${n === 1 ? 'Every' : `Every ${n} weeks on`} ${days.length === 7 ? 'day' : days.join(', ')}`;
  }
  if (a.repeat_freq === 'monthly') base = n === 12 ? `Every year on ${start.getUTCDate()} ${start.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}` : `${n === 1 ? 'Monthly' : `Every ${n} months`} on the ${ord(start.getUTCDate())}`;
  const end = a.repeat_until ? ` · until ${dateOnly(a.repeat_until)}` : a.repeat_count ? ` · ${a.repeat_count} times` : '';
  return `${base} · ${t}${end}`;
}
