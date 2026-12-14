import { useMemo, useRef, useState } from 'react';
import { useApp } from '../ctx';
import { Sheet, HOBBY_EMOJIS, Av } from '../ui';
import { inr, dec, num, repeatText, play, WEEKDAYS, type Attachment } from '../lib';
import { uploadPlanFile } from '../api';

// One form for everything you add for a new hobby: a plan or routine, a one-off buy, or a subscription.
export type AddKind = 'plan' | 'buy' | 'sub';
type Split = 'equal' | 'exact' | 'percent' | 'shares';
type Freq = 'none' | 'daily' | 'weekly' | 'monthly';
const SPLITS: { k: Split; label: string; hint: string }[] = [
  { k: 'equal', label: 'Equally', hint: 'Total ÷ everyone going' },
  { k: 'exact', label: 'Exact ₹', hint: 'Set each person’s amount' },
  { k: 'percent', label: 'By %', hint: 'Percentages should add to 100' },
  { k: 'shares', label: 'By shares', hint: 'e.g. 2 shares vs 1' },
];
const KINDS: { k: AddKind; label: string; hint: string }[] = [
  { k: 'plan', label: '📅 Plan', hint: 'Something you do, once or on repeat. Goes in the calendar.' },
  { k: 'buy', label: '🛍️ Buy', hint: 'Gear, a class pack, a course. Lowers your allowance.' },
  { k: 'sub', label: '🔁 Sub', hint: 'Paid monthly or yearly. You get asked 5 days before it renews.' },
];

export default function AddForm({ initial = 'plan', onClose }: { initial?: AddKind; onClose: () => void }) {
  const { s, act, api, toast } = useApp();
  const others = s.members.filter((m) => m.id !== s.me.id);
  const [kind, setKind] = useState<AddKind>(initial);

  // Hobby (shared by all three)
  const [hobbyId, setHobbyId] = useState<number | 'new'>(s.hobbies[0]?.id ?? 'new');
  const [newName, setNewName] = useState('');
  const [emoji, setEmoji] = useState('🎸');
  const [declared, setDeclared] = useState(false);
  const EVERYDAY = /\b(food|grocer|swiggy|zomato|blinkit|zepto|dinner|lunch|breakfast|coffee|chai|drinks?|alcohol|beer|rent|bill|electric|petrol|diesel|fuel|uber|ola|rapido|cab|taxi|netflix|prime|hotstar|spotify|youtube|phone|recharge|wifi|internet|clothes|shopping|amazon|flipkart|myntra|medicine|doctor|emi|loan|insurance|gift|salon|haircut)\b/i;
  const everyday = hobbyId === 'new' && EVERYDAY.test(newName);
  const hobby = hobbyId === 'new' ? null : s.hobbies.find((h) => h.id === hobbyId) ?? null;
  const hobbyName = hobby ? hobby.name : newName.trim();
  const hobbyEmoji = hobby ? hobby.emoji : emoji;

  // Buy / subscription
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const amt = Number(amount) || 0;
  const cutPerDay = amt > 0 ? amt / 365 / num(s.year.price) : 0;

  // Plan, Google Calendar style
  const pad = (n: number) => String(n).padStart(2, '0');
  const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const init = useMemo(() => { const d = new Date(Date.now() + 864e5); return { date: localDate(d), time: '18:00' }; }, []);
  const [title, setTitle] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [sDate, setSDate] = useState(init.date);
  const [sTime, setSTime] = useState(init.time);
  const [eDate, setEDate] = useState(init.date);
  const [eTime, setETime] = useState('19:00');
  const startMs = new Date(`${sDate}T${allDay ? '00:00' : sTime}:00`).getTime();
  const endMs = allDay ? new Date(`${eDate}T00:00:00`).getTime() + 864e5 : new Date(`${eDate}T${eTime}:00`).getTime();
  const durMin = Math.round((endMs - startMs) / 60000);
  const timeOk = Number.isFinite(durMin) && durMin >= 15 && durMin <= 20160;
  // Moving the start keeps the length, like Google Calendar.
  function moveStart(date: string, time: string) {
    const len = Number.isFinite(durMin) && durMin > 0 ? durMin : 60;
    const ns = new Date(`${date}T${allDay ? '00:00' : time}:00`);
    const ne = new Date(ns.getTime() + (allDay ? Math.max(0, len - 1440) : len) * 60000);
    setSDate(date); setSTime(time); setEDate(localDate(ne)); if (!allDay) setETime(`${pad(ne.getHours())}:${pad(ne.getMinutes())}`);
  }
  const sd = new Date(`${sDate}T12:00:00`);
  const dowName = sd.toLocaleDateString('en-IN', { weekday: 'long' });
  const dayOfMonth = sd.getDate();
  const monthDay = sd.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
  type Preset = 'none' | 'daily' | 'weekly' | 'weekdays' | 'monthly' | 'yearly' | 'custom';
  const [preset, setPreset] = useState<Preset>('none');
  const [freq, setFreq] = useState<Freq>('weekly');
  const [interval, setInterval] = useState(1);
  const startDow = ((sd.getDay() + 6) % 7) + 1;
  const [days, setDays] = useState<number[]>([]);
  const [ends, setEnds] = useState<'never' | 'on' | 'after'>('never');
  const [until, setUntil] = useState('');
  const [count, setCount] = useState(10);
  const rep = ((): { freq: Freq; interval: number; days: number[]; until: string | null; count: number | null } => {
    switch (preset) {
      case 'daily': return { freq: 'daily', interval: 1, days: [], until: null, count: null };
      case 'weekly': return { freq: 'weekly', interval: 1, days: [startDow], until: null, count: null };
      case 'weekdays': return { freq: 'weekly', interval: 1, days: [1, 2, 3, 4, 5], until: null, count: null };
      case 'monthly': return { freq: 'monthly', interval: 1, days: [], until: null, count: null };
      case 'yearly': return { freq: 'monthly', interval: 12, days: [], until: null, count: null };
      case 'custom': return { freq, interval, days: freq === 'weekly' ? (days.length ? days : [startDow]) : [], until: ends === 'on' && until ? until : null, count: ends === 'after' ? count : null };
      default: return { freq: 'none', interval: 1, days: [], until: null, count: null };
    }
  })();
  const activeDays = days.length ? days : [startDow];
  const unit = freq === 'daily' ? 'day' : freq === 'weekly' ? 'week' : 'month';
  const startIso = new Date(startMs || Date.now()).toISOString();
  const summary = rep.freq === 'none' ? '' : repeatText({ repeat_freq: rep.freq, repeat_interval: rep.interval, repeat_days: rep.days,
    repeat_until: rep.until, repeat_count: rep.count, starts_at: startIso }).replace(allDay ? / · \d{1,2}:\d{2}\s?[ap]m/i : /$^/, ' · all day');
  const [place, setPlace] = useState('');
  const [desc, setDesc] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function attachFile(f: File | undefined) {
    if (!f) return;
    setUploading(true);
    try {
      const att = api.demo ? { name: f.name, url: 'https://example.com/' + encodeURIComponent(f.name), kind: 'file' as const, mime: f.type } : await uploadPlanFile(f);
      setFiles((x) => [...x, att]);
    } catch (e) { toast((e as Error).message); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  }
  function addLink() {
    let u = link.trim(); if (!u) return;
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    u = u.replace(/^http:/i, 'https:');
    setFiles((x) => [...x, { name: u.replace(/^https:\/\/(www\.)?/, '').slice(0, 60), url: u, kind: 'link' }]);
    setLink(''); setLinkOpen(false);
  }
  const [cost, setCost] = useState('');
  const [split, setSplit] = useState<Split>('equal');
  const [invited, setInvited] = useState<string[]>([]);
  const [guestOpen, setGuestOpen] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({});
  const total = Number(cost) || 0;
  const people = [s.me.id, ...invited];
  const sum = people.reduce((a, id) => a + (Number(vals[id]) || (split === 'shares' ? 1 : 0)), 0);
  const splitOk = total === 0 || split === 'equal' || split === 'shares' || (split === 'exact' ? Math.abs(sum - total) < 1 : Math.abs(sum - 100) < 0.5);

  const canSave = !!hobbyName && (hobbyId !== 'new' || declared) && (kind === 'plan'
    ? splitOk && timeOk && !uploading && !(preset === 'custom' && ends === 'on' && !until)
    : amt > 0 && (kind === 'buy' || note.trim().length > 0));

  async function save() {
    if (!canSave) return;
    if (kind === 'plan') {
      const sv: Record<string, number> = {};
      if (split !== 'equal') people.forEach((id) => { const v = Number(vals[id]); if (v > 0) sv[id] = v; });
      const ok = await act('bo_create_plan2', {
        p_title: (title.trim() || hobbyName), p_emoji: hobbyEmoji, p_hobby: hobbyName, p_starts_at: startIso,
        p_duration: durMin, p_place: place, p_total: total, p_split: split, p_invitees: invited, p_split_values: sv,
        p_repeat_freq: rep.freq, p_repeat_interval: rep.interval, p_repeat_days: rep.days,
        p_repeat_until: rep.until, p_repeat_count: rep.count,
        p_description: desc, p_all_day: allDay, p_attachments: files,
      }, invited.length ? `Saved · ${invited.length} guest${invited.length > 1 ? 's' : ''} invited` : 'Saved');
      if (ok !== undefined) { play('win'); onClose(); }
      return;
    }
    const h = hobby ? hobby.id : await act<number>('bo_add_hobby_new', { p_name: newName.trim(), p_emoji: emoji, p_declared: declared });
    if (!h) return;
    const ok = kind === 'sub'
      ? await act('bo_add_subscription', { p_hobby: h, p_title: note.trim(), p_amount: amt, p_period: period }, `Allowance −${dec(cutPerDay)}/day from today`)
      : await act('bo_add_expense', { p_hobby: h, p_amount: amt, p_note: note }, `Allowance −${dec(cutPerDay)}/day from today`);
    if (ok !== undefined) { play('coin'); onClose(); }
  }

  const btnLabel = kind === 'buy' ? 'Save buy' : kind === 'sub' ? 'Save subscription'
    : invited.length ? 'Save and invite guests' : 'Save';

  return (
    <Sheet title="Add" onClose={onClose}>
      <div className="field"><span>What are you adding?</span>
        <div className="seg" role="tablist" style={{ margin: 0 }}>
          {KINDS.map((k) => <button key={k.k} role="tab" aria-selected={kind === k.k} className={kind === k.k ? 'on' : ''} onClick={() => setKind(k.k)}>{k.label}</button>)}
        </div>
        <div className="small muted" style={{ margin: '6px 4px 0' }}>{KINDS.find((k) => k.k === kind)!.hint}</div>
      </div>

      <div className="field"><span>For which NEW hobby?</span>
        <div className="chips">
          {s.hobbies.map((h) => <button key={h.id} className={'chip' + (hobbyId === h.id ? ' on' : '')} onClick={() => setHobbyId(h.id)}>{h.emoji} {h.name}</button>)}
          <button className={'chip' + (hobbyId === 'new' ? ' on' : '')} onClick={() => setHobbyId('new')}>+ New hobby</button>
        </div>
      </div>
      {hobbyId === 'new' && (
        <>
          <label className="field"><span>New hobby name</span><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Bouldering" maxLength={40} /></label>
          <div className="field"><span>Icon</span><div className="emojis">{HOBBY_EMOJIS.map((x) => <button key={x} className={emoji === x ? 'on' : ''} onClick={() => setEmoji(x)}>{x}</button>)}</div></div>
          {everyday && <div className="banner small" style={{ color: 'var(--bad)' }}>⚠️ “{newName.trim()}” sounds like everyday spending. That doesn’t count. Only something new you’re starting does.</div>}
          <div className="card newrule">
            <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
              <div className="grow"><b className="small">✅ Counts</b><div className="small muted">Something you’re starting fresh: a class, gear for a new sport, an instrument, a new club or course.</div></div>
              <div className="grow"><b className="small">❌ Doesn’t count</b><div className="small muted">Things you already do or would buy anyway: food, drinks, travel, bills, your existing gym or Netflix.</div></div>
            </div>
            <label className="row" style={{ gap: 10, marginTop: 12 }}>
              <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--fire)', flex: 'none' }} />
              <span className="small"><b>This is new to me.</b> I haven’t done it regularly in the past year. The squad can question it.</span>
            </label>
          </div>
        </>
      )}

      {kind !== 'plan' && (
        <>
          <label className="field"><span>Amount (₹)</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} placeholder={kind === 'sub' ? '1500' : '4000'} /></label>
          {kind === 'sub' && (
            <div className="field"><span>Billed</span><div className="chips">
              <button className={'chip' + (period === 'month' ? ' on' : '')} onClick={() => setPeriod('month')}>Monthly</button>
              <button className={'chip' + (period === 'year' ? ' on' : '')} onClick={() => setPeriod('year')}>Yearly</button></div></div>
          )}
          <label className="field"><span>{kind === 'sub' ? 'What is it?' : 'Note (optional)'}</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'sub' ? 'Guitar lessons' : 'Yamaha F310'} maxLength={60} /></label>
          <div className="banner small">{amt > 0 ? <>From today your allowance drops by <b>{dec(cutPerDay)}</b> a day ({inr(amt)} ÷ 365 ÷ {inr(s.year.price)}). Past days stay as they were.</> : 'Only spend on hobbies or activities that are new to you.'}</div>
        </>
      )}

      {kind === 'plan' && (
        <>
          <input className="gc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={hobbyName ? `Add title (${hobbyName})` : 'Add title'} maxLength={60} aria-label="Title" />

          <div className="gc">
            <div className="gc-row"><span className="gc-ic">🕒</span><span className="grow">All-day</span>
              <button className={'switch' + (allDay ? ' on' : '')} role="switch" aria-checked={allDay} aria-label="All-day" onClick={() => setAllDay((v) => !v)}><i /></button></div>
            <div className="gc-row"><span className="gc-ic" />
              <input type="date" value={sDate} onChange={(e) => moveStart(e.target.value, sTime)} aria-label="Start date" />
              {!allDay && <input type="time" value={sTime} onChange={(e) => moveStart(sDate, e.target.value)} aria-label="Start time" />}</div>
            <div className="gc-row"><span className="gc-ic" />
              <input type="date" value={eDate} min={sDate} onChange={(e) => setEDate(e.target.value)} aria-label="End date" />
              {!allDay && <input type="time" value={eTime} onChange={(e) => setETime(e.target.value)} aria-label="End time" />}</div>
            {!timeOk && <div className="gc-row small" style={{ color: 'var(--bad)' }}><span className="gc-ic" />End must be after the start (15 min to 14 days).</div>}
            <div className="gc-row"><span className="gc-ic">🔁</span>
              <select className="grow" value={preset} onChange={(e) => setPreset(e.target.value as Preset)} aria-label="Repeat">
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly on {dowName}</option>
                <option value="monthly">Monthly on day {dayOfMonth}</option>
                <option value="yearly">Annually on {monthDay}</option>
                <option value="weekdays">Every weekday (Monday to Friday)</option>
                <option value="custom">Custom…</option>
              </select></div>
            {preset === 'custom' && (
              <div className="gc-sub">
                <div className="row" style={{ marginBottom: 10, gap: 8 }}>
                  <span className="small">Repeat every</span>
                  <div className="stepper"><button onClick={() => setInterval((n) => Math.max(1, n - 1))} aria-label="Less often">−</button>
                    <b style={{ fontSize: 18, minWidth: 30 }}>{interval}</b>
                    <button onClick={() => setInterval((n) => Math.min(52, n + 1))} aria-label="More apart">+</button></div>
                  <select value={freq} onChange={(e) => setFreq(e.target.value as Freq)} aria-label="Unit">
                    <option value="daily">day{interval > 1 ? 's' : ''}</option><option value="weekly">week{interval > 1 ? 's' : ''}</option><option value="monthly">month{interval > 1 ? 's' : ''}</option></select>
                </div>
                {freq === 'weekly' && (<>
                  <div className="small muted" style={{ marginBottom: 6 }}>Repeat on</div>
                  <div className="weekdays" style={{ marginBottom: 10 }}>
                    {WEEKDAYS.map((w, i) => (
                      <button key={w} className={activeDays.includes(i + 1) ? 'on' : ''} aria-label={w}
                        onClick={() => setDays(() => { const cur = activeDays; const n = cur.includes(i + 1) ? cur.filter((x) => x !== i + 1) : [...cur, i + 1]; return n.length ? n.sort() : cur; })}>
                        {w[0]}</button>
                    ))}
                  </div></>)}
                <div className="small muted" style={{ marginBottom: 6 }}>Ends</div>
                <div className="chips" style={{ marginBottom: 8 }}>
                  <button className={'chip' + (ends === 'never' ? ' on' : '')} onClick={() => setEnds('never')}>Never</button>
                  <button className={'chip' + (ends === 'on' ? ' on' : '')} onClick={() => setEnds('on')}>On</button>
                  <button className={'chip' + (ends === 'after' ? ' on' : '')} onClick={() => setEnds('after')}>After</button></div>
                {ends === 'on' && <input type="date" value={until} min={sDate} onChange={(e) => setUntil(e.target.value)} aria-label="Last day" />}
                {ends === 'after' && (
                  <div className="row"><div className="stepper"><button onClick={() => setCount((n) => Math.max(1, n - 1))} aria-label="Fewer">−</button>
                    <b style={{ fontSize: 18, minWidth: 40 }}>{count}</b><button onClick={() => setCount((n) => Math.min(1000, n + 1))} aria-label="More">+</button></div>
                    <span className="small">occurrences</span></div>
                )}
                <div className="small muted" style={{ marginTop: 8 }}>{unit && summary}</div>
              </div>
            )}
            {preset !== 'none' && preset !== 'custom' && <div className="gc-row small muted"><span className="gc-ic" />{summary}</div>}
          </div>

          <div className="gc">
            <div className="gc-row"><span className="gc-ic">👥</span>
              <button className="grow gc-link" onClick={() => setGuestOpen((v) => !v)}>{invited.length ? `${invited.length + 1} guests` : 'Add guests'}</button></div>
            {(invited.length > 0 || guestOpen) && (
              <div className="gc-sub">
                <div className="gc-guest"><Av v={s.me.avatar} size={28} /><span className="grow">{s.me.name}<span className="small muted"> · Organiser</span></span></div>
                {invited.map((id) => { const m = s.members.find((x) => x.id === id); return (
                  <div key={id} className="gc-guest"><Av v={m?.avatar} size={28} /><span className="grow">{m?.name}<span className="small muted"> · Awaiting</span></span>
                    <button className="small muted" aria-label={`Remove ${m?.name}`} onClick={() => setInvited((v) => v.filter((x) => x !== id))}>✕</button></div>); })}
                {guestOpen && (
                  <div className="chips" style={{ marginTop: 6 }}>
                    {others.filter((m) => !invited.includes(m.id)).map((m) => <button key={m.id} className="chip" onClick={() => setInvited((v) => [...v, m.id])}><Av v={m.avatar} /> {m.name}</button>)}
                    {others.length === 0 && <span className="small muted">Invite friends to the squad first (Squad → Invite).</span>}
                    {others.length > 0 && others.every((m) => invited.includes(m.id)) && <span className="small muted">Everyone’s invited.</span>}
                  </div>
                )}
                <div className="small muted" style={{ marginTop: 6 }}>Guests get a notification and accept in BO. Once they say yes, it appears in their calendar.</div>
              </div>
            )}
            <div className="gc-row"><span className="gc-ic">📍</span><input className="grow" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Add location" maxLength={80} aria-label="Location" /></div>
            <div className="gc-row" style={{ alignItems: 'flex-start' }}><span className="gc-ic">📝</span>
              <textarea className="grow" rows={desc ? 4 : 1} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Add description" maxLength={2000} aria-label="Description" /></div>
            <div className="gc-row" style={{ alignItems: 'flex-start' }}><span className="gc-ic">📎</span>
              <div className="grow">
                {files.map((f, i) => (
                  <div key={i} className="gc-file"><span>{f.kind === 'link' ? '🔗' : f.mime?.startsWith('image/') ? '🖼️' : '📄'}</span><span className="grow">{f.name}</span>
                    <button className="small muted" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}>✕</button></div>
                ))}
                {linkOpen ? (
                  <div className="row" style={{ gap: 6 }}><input className="grow" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a link" autoFocus aria-label="Link"
                    onKeyDown={(e) => { if (e.key === 'Enter') addLink(); }} /><button className="btn sm" onClick={addLink}>Add</button></div>
                ) : files.length < 10 && (
                  <div className="row" style={{ gap: 14 }}>
                    <button className="gc-link" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? 'Uploading…' : 'Add attachment'}</button>
                    <button className="gc-link" onClick={() => setLinkOpen(true)}>Add link</button>
                  </div>
                )}
                <input ref={fileRef} type="file" hidden accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={(e) => attachFile(e.target.files?.[0])} />
              </div></div>
          </div>

          <div className="gc">
            <div className="gc-row"><span className="gc-ic">₹</span><input className="grow" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder={rep.freq === 'none' ? 'Cost you pay (optional)' : 'Cost per session you pay (optional)'} aria-label="Cost" /></div>
            {total > 0 && (
              <div className="gc-sub">
                <div className="chips" style={{ marginBottom: 10 }}>{SPLITS.map((x) => <button key={x.k} className={'chip' + (split === x.k ? ' on' : '')} onClick={() => setSplit(x.k)}>{x.label}</button>)}</div>
                <div className="small muted" style={{ marginBottom: 8 }}>{SPLITS.find((x) => x.k === split)!.hint}. Only guests who go are charged{rep.freq !== 'none' ? ', session by session' : ''}.</div>
                {split !== 'equal' && people.map((id) => {
                  const m = s.members.find((x) => x.id === id);
                  return <div key={id} className="row" style={{ marginBottom: 8 }}><span className="grow"><Av v={m?.avatar} /> {m?.name}</span>
                    <input style={{ width: 110, height: 40 }} inputMode="decimal" placeholder={split === 'shares' ? '1' : split === 'percent' ? '%' : '₹'} value={vals[id] ?? ''}
                      onChange={(e) => setVals({ ...vals, [id]: e.target.value.replace(/[^0-9.]/g, '') })} /></div>;
                })}
                {split === 'equal' && <div className="small">≈ {inr(total / Math.max(1, people.length))} each{rep.freq !== 'none' ? ' per session' : ''} if everyone comes</div>}
                {!splitOk && <div className="small" style={{ color: 'var(--bad)' }}>{split === 'exact' ? `Amounts add to ${inr(sum)}, not ${inr(total)}` : `Percentages add to ${sum}%, not 100%`}</div>}
              </div>
            )}
          </div>
        </>
      )}

      <button className="btn fire block" disabled={!canSave} onClick={save}>{btnLabel}</button>
    </Sheet>
  );
}
