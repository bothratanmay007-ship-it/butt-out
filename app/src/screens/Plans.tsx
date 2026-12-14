import { useMemo, useState } from 'react';
import { useApp } from '../ctx';
import { Sheet, HOBBY_EMOJIS } from '../ui';
import { inr, dayLabel, clock, num, type Activity } from '../lib';

type Split = 'equal' | 'exact' | 'percent' | 'shares';
const SPLITS: { k: Split; label: string; hint: string }[] = [
  { k: 'equal', label: 'Equally', hint: 'Total ÷ everyone going' },
  { k: 'exact', label: 'Exact ₹', hint: 'Set each person’s amount' },
  { k: 'percent', label: 'By %', hint: 'Percentages should add to 100' },
  { k: 'shares', label: 'By shares', hint: 'e.g. 2 shares vs 1' },
];

function ics(a: Activity) {
  const st = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const s0 = new Date(a.starts_at), e0 = new Date(s0.getTime() + a.duration_min * 60e3);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BO//Plans//EN', 'BEGIN:VEVENT', `UID:plan-${a.id}@bo`, `DTSTAMP:${st(new Date())}`,
    `DTSTART:${st(s0)}`, `DTEND:${st(e0)}`, `SUMMARY:${a.emoji} ${a.title}`, a.place ? `LOCATION:${a.place}` : '', 'END:VEVENT', 'END:VCALENDAR']
    .filter(Boolean).join('\r\n');
}

export default function Plans() {
  const { s, act, who, toast } = useApp();
  const [creating, setCreating] = useState(false);
  const [settleWith, setSettleWith] = useState<{ id: string; amount: number } | null>(null);
  const [settleAmt, setSettleAmt] = useState('');
  const me = s.me.id;

  const upcoming = s.activities.filter((a) => !a.finalized);
  const past = s.activities.filter((a) => a.finalized).reverse();
  const toConfirm = s.settlements.filter((x) => x.to_user === me && !x.confirmed);

  function card(a: Activity) {
    const mine = a.people.find((p) => p.user_id === me);
    const going = a.people.filter((p) => p.status === 'going');
    const host = who(a.host_id);
    return (
      <section key={a.id} className="card">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="avatar" style={{ fontSize: 26 }}>{a.emoji}</div>
          <div className="grow">
            <div style={{ fontWeight: 700, fontSize: 17 }}>{a.title}</div>
            <div className="small muted">{dayLabel(a.starts_at)} · {clock(a.starts_at)}{a.place ? ` · ${a.place}` : ''}</div>
            <div className="small muted">Hosted by {host?.name ?? '—'} · {a.hobby_name}</div>
          </div>
          {num(a.total_cost) > 0 && <span className="pill fire">{inr(a.total_cost)}</span>}
        </div>
        <div className="chips" style={{ margin: '12px 0' }}>
          {a.people.map((p) => {
            const m = who(p.user_id);
            return <span key={p.user_id} className={'pill' + (p.status === 'going' ? ' good' : p.status === 'declined' ? ' bad' : '')}>
              {m?.avatar} {m?.name}{p.status === 'going' && num(p.share) > 0 ? ` · ${inr(p.share)}` : p.status === 'invited' ? ' · ?' : ''}</span>;
          })}
        </div>
        {num(a.total_cost) > 0 && <div className="small muted" style={{ marginBottom: 10 }}>{going.length} going · split {a.split_mode === 'equal' ? 'equally' : `by ${a.split_mode}`} · {who(a.paid_by)?.name} pays, shares count as each person’s hobby spend on the day</div>}
        {!a.finalized && (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {mine?.status === 'invited' && <>
              <button className="btn sm fire" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'going' }, 'You’re in')}>I’m in</button>
              <button className="btn sm" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'declined' }, 'Declined')}>Can’t make it</button></>}
            {mine?.status === 'going' && a.host_id !== me && <button className="btn sm" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'declined' }, 'Dropped out')}>Drop out</button>}
            {mine?.status === 'declined' && <button className="btn sm" onClick={() => act('bo_respond', { p_aid: a.id, p_status: 'going' }, 'You’re in')}>Join after all</button>}
            {mine?.status === 'going' && <a className="btn sm" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(ics(a))}`} download={`plan-${a.id}.ics`}>Add to calendar</a>}
            {a.host_id === me && <button className="btn sm ghost" onClick={() => act('bo_cancel_activity', { p_aid: a.id }, 'Plan cancelled')}>Cancel plan</button>}
          </div>
        )}
      </section>
    );
  }

  return (
    <>
      <header className="top"><div><h1>Plans</h1><div className="sub">Do new things together</div></div>
        <button className="btn sm fire" onClick={() => setCreating(true)} data-tour="newplan">+ Plan</button></header>

      {toConfirm.map((x) => (
        <div className="banner" key={x.id}>
          <b>{who(x.from_user)?.name} says they paid you {inr(x.amount)}</b>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn sm fire" onClick={() => act('bo_confirm_settlement', { p_id: x.id, p_ok: true }, 'Confirmed')}>Got it</button>
            <button className="btn sm" onClick={() => act('bo_confirm_settlement', { p_id: x.id, p_ok: false }, 'Rejected')}>Not received</button>
          </div>
        </div>
      ))}

      <section className="card" data-tour="balances">
        <h2>Balances</h2>
        {s.balances.length === 0 && <div className="muted small">All square.</div>}
        {s.balances.map((b) => {
          const m = who(b.user_id), owesMe = num(b.amount) > 0;
          return (
            <div key={b.user_id} className="row" style={{ padding: '8px 0' }}>
              <div className="avatar sm">{m?.avatar}</div>
              <div className="grow">{owesMe ? <><b>{m?.name}</b> owes you</> : <>You owe <b>{m?.name}</b></>}</div>
              <b style={{ color: owesMe ? 'var(--good)' : 'var(--bad)' }}>{inr(Math.abs(num(b.amount)))}</b>
              {!owesMe && <button className="btn sm fire" onClick={() => { setSettleWith({ id: b.user_id, amount: Math.abs(num(b.amount)) }); setSettleAmt(String(Math.abs(num(b.amount)))); }}>Settle</button>}
            </div>
          );
        })}
      </section>

      <div className="section-title">Upcoming</div>
      {upcoming.length === 0 && <div className="card muted">No plans yet. Start one: a class, a trek, a game night.</div>}
      {upcoming.map(card)}
      {past.length > 0 && <><div className="section-title">Done</div>{past.slice(0, 6).map(card)}</>}

      {creating && <CreatePlan onClose={() => setCreating(false)} />}
      {settleWith && (
        <Sheet title={`Pay ${who(settleWith.id)?.name}`} onClose={() => setSettleWith(null)}>
          <p className="muted small">Pay them outside the app (UPI, cash), then record it here. They’ll be asked to confirm.</p>
          <label className="field"><span>Amount paid (₹)</span><input inputMode="decimal" value={settleAmt} onChange={(e) => setSettleAmt(e.target.value.replace(/[^0-9.]/g, ''))} /></label>
          <button className="btn fire block" disabled={!(Number(settleAmt) > 0)} onClick={async () => {
            const ok = await act('bo_settle', { p_to: settleWith.id, p_amount: Number(settleAmt) }, 'Sent for confirmation');
            if (ok !== undefined) { setSettleWith(null); toast('Sent for confirmation'); }
          }}>I’ve paid {inr(Number(settleAmt) || 0)}</button>
        </Sheet>
      )}
    </>
  );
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
  const [emoji, setEmoji] = useState('🏺');
  const [hobby, setHobby] = useState('');
  const [when, setWhen] = useState(tomorrow);
  const [dur, setDur] = useState(120);
  const [place, setPlace] = useState('');
  const [cost, setCost] = useState('');
  const [split, setSplit] = useState<Split>('equal');
  const [invited, setInvited] = useState<string[]>(others.map((m) => m.id));
  const [vals, setVals] = useState<Record<string, string>>({});
  const total = Number(cost) || 0;
  const people = [s.me.id, ...invited];
  const sum = people.reduce((a, id) => a + (Number(vals[id]) || (split === 'shares' ? 1 : 0)), 0);
  const splitOk = total === 0 || split === 'equal' || split === 'shares' || (split === 'exact' ? Math.abs(sum - total) < 1 : Math.abs(sum - 100) < 0.5);

  async function save() {
    const sv: Record<string, number> = {};
    if (split !== 'equal') people.forEach((id) => { const v = Number(vals[id]); if (v > 0) sv[id] = v; });
    const ok = await act('bo_create_activity', {
      p_title: title.trim(), p_emoji: emoji, p_hobby: (hobby || title).trim(), p_starts_at: new Date(when).toISOString(),
      p_duration: dur, p_place: place, p_total: total, p_split: split, p_invitees: invited, p_split_values: sv,
    }, 'Plan created · invites sent');
    if (ok !== undefined) onClose();
  }

  return (
    <Sheet title="New plan" onClose={onClose}>
      <label className="field"><span>What</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Pottery class" maxLength={60} /></label>
      <div className="field"><span>Icon</span><div className="emojis">{HOBBY_EMOJIS.map((x) => <button key={x} className={emoji === x ? 'on' : ''} onClick={() => setEmoji(x)}>{x}</button>)}</div></div>
      <label className="field"><span>Hobby it counts towards (new hobbies only)</span><input value={hobby} onChange={(e) => setHobby(e.target.value)} placeholder={title || 'Pottery'} maxLength={40} list="hob" />
        <datalist id="hob">{s.hobbies.map((h) => <option key={h.id} value={h.name} />)}</datalist></label>
      <div className="grid2">
        <label className="field"><span>When</span><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <label className="field"><span>How long</span><select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
          {[60, 90, 120, 180, 240, 360, 480].map((m) => <option key={m} value={m}>{m < 120 ? `${m} min` : `${m / 60} h`}</option>)}</select></label>
      </div>
      <label className="field"><span>Where (optional)</span><input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Clay Studio" maxLength={80} /></label>
      <div className="field"><span>Invite</span><div className="chips">
        {others.length === 0 && <span className="small muted">Invite friends to the squad first (Squad → Invite).</span>}
        {others.map((m) => <button key={m.id} className={'chip' + (invited.includes(m.id) ? ' on' : '')}
          onClick={() => setInvited((v) => v.includes(m.id) ? v.filter((x) => x !== m.id) : [...v, m.id])}>{m.avatar} {m.name}</button>)}</div></div>
      <label className="field"><span>Total cost, you pay (₹, 0 if free)</span><input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="3000" /></label>
      {total > 0 && (
        <div className="card">
          <h3>Split</h3>
          <div className="chips" style={{ marginBottom: 10 }}>{SPLITS.map((x) => <button key={x.k} className={'chip' + (split === x.k ? ' on' : '')} onClick={() => setSplit(x.k)}>{x.label}</button>)}</div>
          <div className="small muted" style={{ marginBottom: 8 }}>{SPLITS.find((x) => x.k === split)!.hint}. Only people who say yes are charged.</div>
          {split !== 'equal' && people.map((id) => {
            const m = s.members.find((x) => x.id === id);
            return <div key={id} className="row" style={{ marginBottom: 8 }}><span className="grow">{m?.avatar} {m?.name}</span>
              <input style={{ width: 110, height: 40, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--card)', padding: '0 10px' }}
                inputMode="decimal" placeholder={split === 'shares' ? '1' : split === 'percent' ? '%' : '₹'} value={vals[id] ?? ''}
                onChange={(e) => setVals({ ...vals, [id]: e.target.value.replace(/[^0-9.]/g, '') })} /></div>;
          })}
          {split === 'equal' && <div className="small">≈ {inr(total / Math.max(1, people.length))} each if everyone comes</div>}
          {!splitOk && <div className="small" style={{ color: 'var(--bad)' }}>{split === 'exact' ? `Amounts add to ${inr(sum)}, not ${inr(total)}` : `Percentages add to ${sum}%, not 100%`}</div>}
        </div>
      )}
      <button className="btn fire block" disabled={!title.trim() || !splitOk} onClick={save}>Create and invite</button>
    </Sheet>
  );
}
