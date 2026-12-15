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
  week?: { week_start: string; week_end: string; budget: number; used: number; left: number; days_left: number; flow: number } | null;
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
  duel_loss: 'Duel lost', quest: 'Weekly quest', session: 'Routine session', habit_streak: 'Routine streak', daily: 'Daily challenge', week: 'Weekly budget payout',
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

// --- sound + music kit (WebAudio, synthesised; no files) ---
// Respects the iPhone silent switch (WebAudio is muted when the ringer is off), so it stays discreet.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
export let soundOn = true;
export const setSound = (on: boolean) => { soundOn = on; if (!on) music(null); };
function ac() {
  ctx = ctx ?? new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  if (!master) { master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination); }
  return ctx;
}
function tone(f: number, t0: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: GainNode, slideTo?: number) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(to ?? master);
  o.start(at); o.stop(at + dur + 0.05);
}
function swell(f: number, dur: number, up: boolean) {
  if (!ctx || !master) return;
  const at = ctx.currentTime;
  [f, f * 1.5, f * 2].forEach((fr, i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(up ? fr : fr * 1.25, at); o.frequency.linearRampToValueAtTime(up ? fr * 1.25 : fr, at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.045 / (i + 1), at + dur * 0.5); g.gain.linearRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(master!); o.start(at); o.stop(at + dur + 0.05);
  });
}
function noise(t0: number, dur: number, vol = 0.05) {
  if (!ctx || !master) return;
  const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; g.gain.value = vol;
  src.connect(g).connect(master); src.start(ctx.currentTime + t0);
}
export type Sfx = 'tap' | 'coin' | 'level' | 'low' | 'win' | 'start' | 'go' | 'fail' | 'hit' | 'flip' | 'match' | 'miss' | 'fanfare' | 'pop' | 'inhale' | 'exhale';
export function play(kind: Sfx) {
  if (!soundOn) return;
  try {
    ac();
    switch (kind) {
      case 'tap': tone(660, 0, 0.08, 'triangle', 0.08); break;
      case 'pop': tone(520, 0, 0.06, 'sine', 0.1, undefined, 880); break;
      case 'coin': tone(988, 0, 0.08, 'square', 0.05); tone(1319, 0.08, 0.18, 'square', 0.05); break;
      case 'low': tone(180, 0, 0.25, 'sine', 0.12); break;
      case 'win': [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.2, 'triangle', 0.08)); break;
      case 'level': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.32, 'triangle', 0.09)); break;
      case 'start': tone(330, 0, 0.25, 'sine', 0.08, undefined, 990); noise(0, 0.2, 0.025); break;
      case 'go': tone(1175, 0, 0.12, 'square', 0.07); tone(1568, 0.06, 0.16, 'square', 0.05); break;
      case 'fail': tone(140, 0, 0.22, 'sawtooth', 0.06, undefined, 90); break;
      case 'hit': tone(880, 0, 0.07, 'triangle', 0.09); tone(1320, 0.05, 0.12, 'triangle', 0.07); break;
      case 'flip': noise(0, 0.05, 0.05); tone(1400, 0, 0.04, 'triangle', 0.04); break;
      case 'match': [784, 988, 1319].forEach((f, i) => tone(f, i * 0.06, 0.18, 'triangle', 0.07)); break;
      case 'miss': tone(392, 0, 0.12, 'sine', 0.07); tone(330, 0.1, 0.16, 'sine', 0.06); break;
      case 'fanfare': [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.28, 'triangle', 0.09));
        [1047, 1319, 1568].forEach((f) => tone(f, 0.55, 0.7, 'triangle', 0.06)); noise(0.55, 0.4, 0.02); break;
      case 'inhale': swell(220, 3.8, true); break;
      case 'exhale': swell(220, 3.8, false); break;
    }
  } catch { /* audio unavailable */ }
  try { navigator.vibrate?.(kind === 'low' || kind === 'fail' ? [40, 40, 40] : 18); } catch { /* no vibration */ }
}

// Background music for games: 'calm' (soft chord pads) or 'upbeat' (pentatonic arpeggio + bass). music(null) stops it.
let musicTimer: ReturnType<typeof setInterval> | null = null;
let musicBus: GainNode | null = null;
export function music(kind: 'calm' | 'upbeat' | null) {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  if (musicBus && ctx) { const b = musicBus; b.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3); setTimeout(() => b.disconnect(), 1500); musicBus = null; }
  if (!kind || !soundOn) return;
  try {
    const c = ac();
    musicBus = c.createGain(); musicBus.gain.value = kind === 'calm' ? 0.55 : 0.45; musicBus.connect(master!);
    const bus = musicBus;
    const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [130.8, 196, 261.6], [196, 246.9, 293.7]]; // Am F C G
    const penta = [523.3, 587.3, 659.3, 784, 880, 1046.5];
    let step = 0, next = c.currentTime + 0.05;
    const beat = kind === 'calm' ? 2.4 : 0.25;
    const schedule = () => {
      if (!ctx || musicBus !== bus) return;
      while (next < ctx.currentTime + 0.6) {
        const t0 = next - ctx.currentTime;
        if (kind === 'calm') {
          chords[step % 4].forEach((f) => tone(f, t0, beat * 1.1, 'sine', 0.03, bus));
          if (step % 2 === 0) tone(chords[step % 4][2] * 2, t0 + beat / 2, 1.2, 'sine', 0.012, bus);
        } else {
          const ch = chords[Math.floor(step / 8) % 4];
          tone(penta[(step * 3 + Math.floor(step / 8)) % penta.length], t0, 0.18, 'triangle', 0.022, bus);
          if (step % 4 === 0) tone(ch[0] / 2, t0, 0.32, 'sine', 0.05, bus);
          if (step % 2 === 1) tone(ch[1] * 2, t0, 0.06, 'square', 0.006, bus);
        }
        next += beat; step++;
      }
    };
    schedule(); musicTimer = setInterval(schedule, 200);
  } catch { /* audio unavailable */ }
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
