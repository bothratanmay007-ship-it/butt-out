import { createClient, type Session } from '@supabase/supabase-js';
import type { State, Gate, Member, Activity } from './lib';
import type { Raw } from './insights';

export const SUPABASE_URL = 'https://cprvriofpklytbjpxujn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_j8kcC-vEU6TuoT7ARMobiA_zkJPEkr7';
export const FN = `${SUPABASE_URL}/functions/v1`;

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});

export interface Api {
  demo: boolean;
  state(): Promise<State | Gate>;
  call<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T>;
}

function friendly(msg: string) {
  if (/fetch|network/i.test(msg)) return 'No connection. Try again.';
  if (/profiles_av_unique/.test(msg)) return 'Someone in the squad already has that face. Pick another.';
  return msg.replace(/^.*?exception:\s*/i, '');
}

export const live: Api = {
  demo: false,
  async state() {
    const { data, error } = await sb.rpc('bo_state');
    if (error) throw new Error(friendly(error.message));
    return data as State | Gate;
  },
  async call<T>(fn: string, args: Record<string, unknown> = {}) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(friendly(error.message));
    if (['bo_create_activity', 'bo_create_plan', 'bo_create_plan2', 'bo_respond', 'bo_settle'].includes(fn)) {
      void fetch(`${FN}/push-send`, { method: 'POST' }).catch(() => undefined);
    }
    if (['bo_create_activity', 'bo_create_plan', 'bo_create_plan2', 'bo_respond', 'bo_cancel_activity', 'bo_skip_session', 'bo_plan_extras', 'bo_leave_squad'].includes(fn)) gcalSync();
    return data as T;
  },
};

// Push plan changes to everyone's Google Calendar (safe to call often).
export function gcalSync() { void fetch(`${FN}/gcal/sync`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => undefined); }
export async function gcalDisconnect() {
  const { data } = await sb.auth.getSession();
  const r = await fetch(`${FN}/gcal/disconnect`, { method: 'POST', headers: { authorization: `Bearer ${data.session?.access_token ?? ''}` } });
  if (!r.ok) throw new Error('Couldn’t disconnect. Try again.');
}

export async function uploadPlanFile(file: File): Promise<{ name: string; url: string; kind: 'file'; mime: string }> {
  if (file.size > 10 * 1024 * 1024) throw new Error('Files up to 10 MB.');
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error('Sign in first.');
  const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);
  const path = `${u.user.id}/${crypto.randomUUID()}-${safe}`;
  const { error } = await sb.storage.from('plan-files').upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw new Error(/mime|type/i.test(error.message) ? 'That file type isn’t supported. Photos, PDFs and documents work.' : error.message);
  return { name: file.name, url: sb.storage.from('plan-files').getPublicUrl(path).data.publicUrl, kind: 'file', mime: file.type };
}

export async function getSession(): Promise<Session | null> {
  const { data } = await sb.auth.getSession();
  return data.session;
}

// ---------------------------------------------------------------- demo (tutorial + "try it") ------
const ME = 'demo-me';
const iso = (minsAgo: number) => new Date(Date.now() - minsAgo * 60e3).toISOString();
const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);

function atToday(h: number, daysAgo = 0) {
  const d = new Date(Date.now() + 5.5 * 3600e3); d.setUTCHours(h, 0, 0, 0);
  return new Date(d.getTime() - 5.5 * 3600e3 - daysAgo * 864e5).toISOString();
}
function plan(p: Partial<Activity> & Pick<Activity, 'id' | 'host_id' | 'title' | 'emoji' | 'hobby_name' | 'starts_at' | 'people'>): Activity {
  return { duration_min: 120, place: null, total_cost: 0, split_mode: 'equal', paid_by: p.host_id, finalized: false, cancelled: false,
    repeat_freq: 'none', repeat_interval: 1, repeat_days: [], repeat_until: null, repeat_count: null, next_date: p.starts_at.slice(0, 10),
    today_session: false, yesterday_session: false, upcoming: [], my_done: [], my_skips: [], done_today: [], streak: 0, sessions_done: 0, ...p };
}

function demoState(): State {
  const today = todayIST();
  const m = (id: string, name: string, avatar: string, xp: number, streak: number, base: number, cut: number, allow: number, smoked: number, badges: string[]): Member =>
    ({ id, name, avatar, is_admin: id === ME, joined_at: iso(60 * 24 * 40), xp, streak, baseline: base, cut_pct: cut,
       today_allowance: allow, today_smoked: smoked, badges, last_log: iso(35) });
  const ledger = Array.from({ length: 14 }, (_, i) => {
    const allowance = 8.5 - Math.floor(i / 5) * 0.5, smoked = [6, 7.5, 8, 5.5, 9, 7, 6.5, 8, 7, 6, 9.5, 8, 7, 7.5][i];
    return { day: addDays(today, -1 - i), year_id: 1, baseline: 10, spend_cut: 1.37, payback: 0, bonus: 0.01, carry_in: 0.2,
             raw: allowance + 0.2, allowance, carry: 0.2, smoked, over: Math.max(0, smoked - allowance),
             under: Math.max(0, allowance - smoked), xp: 0 };
  });
  const vape = typeof location !== 'undefined' && location.search.includes('vape');
  return {
    member: true, today, now: new Date().toISOString(),
    week: { week_start: today, week_end: today, budget: 59.5, used: 22, left: 37.5, days_left: 4, flow: 0.6 },
    habit: vape ? { kind: 'vape' as const, level: 62, level_at: iso(60 * 20), checked_today: false } : { kind: 'cig' as const, level: null, level_at: null, checked_today: false },
    me: { id: ME, name: 'You', avatar: 'av:0', is_admin: true, sound: true, tutorial_done: false, goal_name: 'Goa trip', goal_amount: 25000, joined_at: iso(60 * 24 * 40) },
    invite_code: 'demo',
    year: { year_no: 1, start_date: addDays(today, -40), end_date: addDays(today, 324), baseline: 10, price: 28, day_no: 41, price_editable: false },
    calc: { allowance: 8.5, raw: 8.62, spend_cut: 1.37, payback: 0.07, bonus: 0.01, carry_in: 0.05, baseline: 10 },
    logs_today: [
      { id: 3, at: iso(35), qty: 1, source: 'shortcut' }, { id: 2, at: iso(190), qty: 0.5, source: 'app' },
      { id: 1, at: iso(310), qty: 1, source: 'shortcut' }, { id: 0, at: iso(420), qty: 1, source: 'android' },
    ],
    ledger, last_close: ledger[0],
    xp: 2380, xp_today: 0,
    xp_log: [{ at: iso(600), amount: 50, reason: 'under' }, { at: iso(600), amount: 20, reason: 'clean_day' }, { at: iso(900), amount: 40, reason: 'activity' }],
    not_burned: 16240, year_spend: 14000,
    members: [
      m(ME, 'You', 'av:0', 2380, 6, 10, 31, 8.5, 3.5, ['first_clean', 'first_hobby', 'social']),
      m('d2', 'Rohan', 'av:4', 2910, 9, 15, 38, 12, 5, ['first_clean', 'streak_7', 'first_hobby', 'zero_day']),
      m('d3', 'Kabir', 'av:10', 1640, 2, 8, 19, 7, 6.5, ['first_clean', 'craving_10']),
      m('d4', 'Ishaan', 'av:15', 980, 0, 12, 8, 11.5, 12.5, ['first_hobby']),
    ],
    feed: [
      { id: 9, user_id: 'd2', at: iso(12), kind: 'log', text: 'logged ½', data: {} },
      { id: 8, user_id: 'd3', at: iso(48), kind: 'craving', text: 'beat a craving', data: {} },
      { id: 7, user_id: ME, at: iso(35), kind: 'log', text: 'logged 1', data: {} },
      { id: 6, user_id: 'd2', at: iso(130), kind: 'badge', text: 'earned the Week of Fire badge', data: { badge: 'streak_7' } },
      { id: 5, user_id: 'd4', at: iso(240), kind: 'spend', text: 'put ₹2,400 into 🧗 Bouldering (monthly pass)', data: {} },
      { id: 4, user_id: 'd3', at: iso(400), kind: 'duel', text: 'accepted Rohan\'s duel: 100 XP, 3 days from tomorrow', data: {} },
      { id: 3, user_id: ME, at: iso(700), kind: 'plan', text: 'planned 🏺 Pottery class', data: {} },
    ],
    hobbies: [
      { id: 1, name: 'Guitar', emoji: '🎸', created_at: iso(60 * 24 * 30), spent: 7000 },
      { id: 2, name: 'Pottery', emoji: '🏺', created_at: iso(60 * 24 * 10), spent: 1500 },
      { id: 3, name: 'Swimming', emoji: '🏊', created_at: iso(60 * 24 * 5), spent: 5500 },
    ],
    expenses: [
      { id: 3, hobby_id: 3, amount: 5500, spent_on: addDays(today, -5), kind: 'one_time', note: 'Pool membership' },
      { id: 2, hobby_id: 1, amount: 1500, spent_on: addDays(today, -12), kind: 'subscription', note: 'Guitar lessons' },
      { id: 1, hobby_id: 1, amount: 5500, spent_on: addDays(today, -30), kind: 'one_time', note: 'Yamaha F310' },
    ],
    subs: [{ id: 1, hobby_id: 1, title: 'Guitar lessons', amount: 1500, period: 'month', started_on: addDays(today, -26), period_end: addDays(today, 4), decision: 'pending', status: 'active' }],
    activities: [
      plan({ id: 7, host_id: ME, title: 'Guitar practice', emoji: '🎸', hobby_name: 'Guitar', starts_at: atToday(19), duration_min: 30,
        repeat_freq: 'daily', today_session: true, upcoming: [today, addDays(today, 1), addDays(today, 2)], next_date: today,
        my_done: [addDays(today, -1), addDays(today, -2), addDays(today, -3), addDays(today, -4)], streak: 4, sessions_done: 11,
        people: [{ user_id: ME, status: 'going', share: 0, split_value: null }] }),
      plan({ id: 8, host_id: 'd2', title: 'Badminton', emoji: '🏸', hobby_name: 'Badminton', starts_at: atToday(7, -14), duration_min: 90,
        place: 'Court 3', total_cost: 400, repeat_freq: 'weekly', repeat_days: [1, 3, 5], today_session: true,
        upcoming: [today, addDays(today, 2), addDays(today, 4)], next_date: today, my_done: [addDays(today, -3)], streak: 5, sessions_done: 6,
        done_today: ['d2'], people: [{ user_id: 'd2', status: 'going', share: 0, split_value: null }, { user_id: ME, status: 'going', share: 0, split_value: null },
          { user_id: 'd3', status: 'going', share: 0, split_value: null }] }),
      plan({ id: 1, host_id: ME, title: 'Pottery class', emoji: '🏺', hobby_name: 'Pottery', starts_at: new Date(Date.now() + 2 * 864e5).toISOString(),
        duration_min: 120, place: 'Clay Studio', total_cost: 3000, split_mode: 'equal', paid_by: ME, finalized: false, cancelled: false,
        people: [{ user_id: ME, status: 'going', share: 1000, split_value: null }, { user_id: 'd2', status: 'going', share: 1000, split_value: null },
                 { user_id: 'd3', status: 'going', share: 1000, split_value: null }, { user_id: 'd4', status: 'invited', share: 0, split_value: null }] }),
      plan({ id: 2, host_id: 'd2', title: 'Sunday trek', emoji: '🥾', hobby_name: 'Trekking', starts_at: new Date(Date.now() + 5 * 864e5).toISOString(),
        duration_min: 300, place: 'Sinhagad', total_cost: 0, split_mode: 'equal', paid_by: 'd2', finalized: false, cancelled: false,
        people: [{ user_id: 'd2', status: 'going', share: 0, split_value: null }, { user_id: ME, status: 'invited', share: 0, split_value: null }] }),
    ],
    balances: [{ user_id: 'd3', amount: 800 }, { user_id: 'd2', amount: -450 }],
    settlements: [],
    duels: [{ id: 1, challenger: 'd2', opponent: 'd3', stake: 100, days: 3, start_day: today, end_day: addDays(today, 2), status: 'active', winner: null, c_ratio: null, o_ratio: null }],
    quest: { week_start: today, title: 'Squad clean days: everyone within allowance 5 days this week', kind: 'clean_days', target: 20, progress: 13 },
    cravings_today: 1, games_today: 1,
    unconfirmed: new URLSearchParams(location.search).has('unconfirmed') ? [{ day: addDays(today, -1), allowance: 8.5 }] : [],
    daily: { kind: 'session', title: 'Tick off a routine session today', progress: 0, goal: 1, ready: false, claimed: false },
    notifications: [{ id: 1, at: iso(300), kind: 'invite', text: 'Rohan invited you to Sunday trek', data: {}, read: false }],
  };
}


// Sample history for Trends and the quit tracker: ~7 weeks trending down from 10 a day,
// heavy after morning tea, mid-afternoon and late night, worse on Fridays and Saturdays.
function demoRaw(today: string, quit: Raw['quit']): Raw {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ledger: Raw['ledger'] = [], logs: Raw['logs'] = [], cravings: Raw['cravings'] = [], xp: Raw['xp'] = [];
  const weights = [0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 6, 4, 2, 3, 2, 3, 5, 4, 2, 3, 3, 4, 6, 4]; // by hour
  const pick = () => { const t = weights.reduce((a, b) => a + b, 0); let r = rnd() * t; for (let h = 0; h < 24; h++) { r -= weights[h]; if (r <= 0) return h; } return 22; };
  for (let i = 48; i >= 1; i--) {
    const day = addDays(today, -i);
    const wd = (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7;
    const allowance = Math.max(6, 9 - Math.floor((48 - i) / 12) * 0.5);
    let smoked = Math.max(2, Math.round((10 - (48 - i) * 0.075 + (wd >= 4 && wd <= 5 ? 1.5 : 0) + (rnd() - 0.5) * 2) * 2) / 2);
    ledger.push({ day, allowance, smoked, xp: smoked <= allowance ? 70 : -20, confirmed: true });
    xp.push({ day, amount: smoked <= allowance ? 50 : -20, reason: smoked <= allowance ? 'under' : 'over' });
    if (smoked <= allowance) xp.push({ day, amount: 20, reason: 'clean_day' });
    const late = Math.floor((48 - i) / 16); // first smoke drifts later over time
    for (let k = 0; k < Math.ceil(smoked); k++) {
      let h = pick(); if (k === 0) h = 9 + late; const mnt = Math.floor(rnd() * 60);
      const at = new Date(`${h < 4 ? addDays(day, 1) : day}T${String(h).padStart(2, '0')}:${String(mnt).padStart(2, '0')}:00+05:30`).toISOString();
      logs.push({ at, day, qty: k === Math.ceil(smoked) - 1 && smoked % 1 ? 0.5 : 1 });
    }
    if (rnd() < 0.45) { const h = [11, 16, 17, 22][Math.floor(rnd() * 4)]; cravings.push({ at: new Date(`${day}T${h}:15:00+05:30`).toISOString(), beaten: rnd() < 0.75 }); xp.push({ day, amount: 10, reason: 'craving' }); }
    if (i % 9 === 0) xp.push({ day, amount: 15, reason: 'session' });
  }
  xp.push({ day: addDays(today, -20), amount: 50, reason: 'quit_set' });
  logs.sort((a, b) => a.at.localeCompare(b.at));
  return { today, quit, scores: [{ id: ME, score: 2210 }, { id: 'd2', score: 2650 }, { id: 'd3', score: 1490 }, { id: 'd4', score: 860 }], logs, ledger, xp, cravings };
}

function demoVape(st: State): State {
  if (!st.habit || st.habit.kind !== 'vape') return st;
  st.year.baseline = 25; st.year.price = 9; st.calc = { ...st.calc, baseline: 25, raw: 22.7, allowance: 22.5, spend_cut: 4.26 };
  st.logs_today = [{ id: 9, at: iso(60 * 20), qty: 12, source: 'vape' }];
  const me = st.members.find((m) => m.id === ME); if (me) { me.today_smoked = 12; me.today_allowance = 22.5; }
  return st;
}
export function makeDemo(): Api & { reset(): void } {
  let s = demoVape(demoState());
  const freshQuit = (): Raw['quit'] => [
    { id: ME, quit_date: addDays(todayIST(), 75), quit_set_on: addDays(todayIST(), -20), quit_first: addDays(todayIST(), 75) },
    { id: 'd2', quit_date: addDays(todayIST(), 41), quit_set_on: addDays(todayIST(), -30), quit_first: addDays(todayIST(), 41) },
    { id: 'd3', quit_date: null, quit_set_on: null, quit_first: null },
    { id: 'd4', quit_date: addDays(todayIST(), 160), quit_set_on: addDays(todayIST(), -5), quit_first: addDays(todayIST(), 120) },
  ];
  let quit = freshQuit();
  const meRow = () => s.members.find((m) => m.id === ME)!;
  return {
    demo: true,
    reset() { s = demoVape(demoState()); quit = freshQuit(); },
    async state() { return structuredClone(s); },
    async call<T>(fn: string, args: Record<string, unknown> = {}) {
      if (fn === 'bo_gcal_status') return { connected: false } as T;
      if (fn === 'bo_hobby_checks') return [
        { id: 91, user_id: 'd4', name: 'Bouldering', emoji: '🧗', created_at: iso(60 * 30), disputed: false, spent: 2400, flags: 1, needed: 2, mine: false, flagged_by_me: false },
        { id: 92, user_id: ME, name: 'Guitar', emoji: '🎸', created_at: iso(60 * 24 * 12), disputed: false, spent: 7000, flags: 0, needed: 2, mine: true, flagged_by_me: false },
      ] as T;
      if (fn === 'bo_flag_hobby') return { disputed: false, flags: 2, needed: 2 } as T;
      if (fn === 'bo_vape_checkin') {
        const last = Number(s.habit?.level ?? 100), lvl = Number(args.p_level);
        const used = Math.round((args.p_new ? last + (100 - lvl) : last - lvl) * 2) / 2;
        if (used < 0) throw new Error(`That’s higher than last time (${last}%). Did you start a new one?`);
        if (used > 0 && !args.p_yesterday) { s.logs_today.unshift({ id: Date.now(), at: new Date().toISOString(), qty: used, source: 'vape' }); meRow().today_smoked += used; }
        if (args.p_yesterday) s.unconfirmed = [];
        s.habit = { kind: 'vape', level: lvl, level_at: new Date().toISOString(), checked_today: true };
        return used as T;
      }
      if (fn === 'bo_gcal_start') throw new Error('Demo: this would open Google sign-in.');
      if (fn === 'bo_insights') {
        const r = demoRaw(s.today, structuredClone(quit));
        s.logs_today.forEach((l) => r.logs.push({ at: l.at, day: s.today, qty: l.qty }));
        return r as T;
      } else if (fn === 'bo_set_quit_date') {
        const q = quit.find((x) => x.id === ME)!; const d = String(args.p_date);
        const change = !q.quit_date ? 'set' : d < q.quit_date ? 'earlier' : 'later';
        const xp = change === 'set' ? 50 : change === 'earlier' ? 25 : -100;
        if (!q.quit_date) q.quit_set_on = s.today;
        q.quit_date = d; s.xp += xp; s.xp_today += xp; meRow().xp += xp;
        return { change, xp } as T;
      } else if (fn === 'bo_create_plan2') {
        const id = Date.now();
        s.activities.unshift(plan({ id, host_id: ME, title: String(args.p_title), emoji: String(args.p_emoji), hobby_name: String(args.p_hobby),
          starts_at: String(args.p_starts_at), duration_min: Number(args.p_duration), place: (args.p_place as string) || null,
          repeat_freq: args.p_repeat_freq as Activity['repeat_freq'], repeat_interval: Number(args.p_repeat_interval), repeat_days: args.p_repeat_days as number[],
          repeat_until: (args.p_repeat_until as string) ?? null, repeat_count: (args.p_repeat_count as number) ?? null,
          description: (args.p_description as string) || null, all_day: !!args.p_all_day, attachments: args.p_attachments as Activity['attachments'],
          people: [{ user_id: ME, status: 'going', share: 0, split_value: null }, ...((args.p_invitees as string[]) ?? []).map((u) => ({ user_id: u, status: 'invited' as const, share: 0, split_value: null }))] }));
        return id as T;
      } else if (fn === 'bo_log') {
        const qty = Number(args.p_qty);
        s.logs_today.unshift({ id: Date.now(), at: new Date().toISOString(), qty, source: 'app' });
        meRow().today_smoked += qty;
        s.feed.unshift({ id: Date.now(), user_id: ME, at: new Date().toISOString(), kind: 'log', text: qty === 1 ? 'logged 1' : 'logged ½', data: {} });
      } else if (fn === 'bo_undo_log') {
        const l = s.logs_today.find((x) => x.id === args.p_id);
        if (l) { meRow().today_smoked -= l.qty; s.logs_today = s.logs_today.filter((x) => x !== l); }
      } else if (fn === 'bo_craving') {
        const firstGame = args.p_game && s.games_today === 0, firstBeat = args.p_beaten && s.cravings_today === 0;
        s.cravings_today += 1; if (args.p_game) s.games_today += 1;
        const xp = (firstGame ? 10 : 0) + (firstBeat ? 10 : 0);
        s.xp += xp; s.xp_today += xp; meRow().xp += xp;
        return xp as T;
      } else if (fn === 'bo_session_done') {
        const a = s.activities.find((x) => x.id === args.p_aid);
        if (a && !a.done_today.includes(ME)) { a.done_today.push(ME); a.my_done.unshift(s.today); a.streak += 1; s.xp += 15; s.xp_today += 15; meRow().xp += 15;
          s.daily.progress = 1; s.daily.ready = true; return 15 as T; }
        return 0 as T;
      } else if (fn === 'bo_undo_session') {
        const a = s.activities.find((x) => x.id === args.p_aid);
        if (a) { a.done_today = a.done_today.filter((u) => u !== ME); a.my_done = a.my_done.filter((d) => d !== s.today); a.streak = Math.max(0, a.streak - 1); }
      } else if (fn === 'bo_skip_session') {
        const a = s.activities.find((x) => x.id === args.p_aid);
        if (a) a.my_skips = args.p_skip ? [...a.my_skips, String(args.p_day)] : a.my_skips.filter((d) => d !== args.p_day);
      } else if (fn === 'bo_claim_daily') {
        if (s.daily.ready && !s.daily.claimed) { s.daily.claimed = true; s.xp += 25; s.xp_today += 25; meRow().xp += 25; return 25 as T; }
        throw new Error('not done yet');
      } else if (fn === 'bo_confirm_day') {
        s.unconfirmed = (s.unconfirmed ?? []).filter((u) => u.day !== args.p_day);
        return 190 as T;
      } else if (fn === 'bo_log_at') {
        const qty = Number(args.p_qty);
        s.logs_today.push({ id: Date.now(), at: String(args.p_at), qty, source: 'app' });
        s.logs_today.sort((a, b) => b.at.localeCompare(a.at)); meRow().today_smoked += qty;
      } else if (fn === 'bo_add_expense') {
        const amt = Number(args.p_amount);
        s.year_spend += amt; s.calc.spend_cut += amt / 365 / s.year.price;
        s.calc.raw -= amt / 365 / s.year.price; s.calc.allowance = Math.max(0, Math.floor(s.calc.raw * 2) / 2);
        const h = s.hobbies.find((x) => x.id === args.p_hobby); if (h) h.spent += amt;
      }
      return undefined as T;
    },
  };
}
