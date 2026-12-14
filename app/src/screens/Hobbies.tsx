import { useState } from 'react';
import { useApp } from '../ctx';
import { Sheet, HOBBY_EMOJIS, Av } from '../ui';
import { inr, dec, num, dateOnly, play, repeatText } from '../lib';

type Mode = null | 'spend' | 'sub' | 'goal' | 'settle';

export default function Hobbies() {
  const { s, act, who } = useApp();
  const [settleWith, setSettleWith] = useState<string | null>(null);
  const [settleAmt, setSettleAmt] = useState('');
  const toConfirm = s.settlements.filter((x) => x.to_user === s.me.id && !x.confirmed);
  const routinesFor = (name: string) => s.activities.filter((a) => a.repeat_freq !== 'none' && a.hobby_name.toLowerCase() === name.toLowerCase()
    && a.people.some((p) => p.user_id === s.me.id && p.status === 'going'));
  const [mode, setMode] = useState<Mode>(null);
  const [hobbyId, setHobbyId] = useState<number | 'new'>(s.hobbies[0]?.id ?? 'new');
  const [newName, setNewName] = useState('');
  const [emoji, setEmoji] = useState('🎸');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [goalName, setGoalName] = useState(s.me.goal_name ?? '');
  const [goalAmt, setGoalAmt] = useState(s.me.goal_amount ? String(s.me.goal_amount) : '');
  const hobbyName = (id: number) => s.hobbies.find((h) => h.id === id);
  const amt = Number(amount);
  const cutPerDay = amt > 0 ? amt / 365 / num(s.year.price) : 0;
  const goalPct = s.me.goal_amount ? Math.min(1, num(s.not_burned) / num(s.me.goal_amount)) : 0;

  function open(m: Mode) {
    setAmount(''); setNote(''); setNewName('');
    setHobbyId(s.hobbies[0]?.id ?? 'new');
    setMode(m);
  }

  async function ensureHobby(): Promise<number | undefined> {
    if (hobbyId !== 'new') return hobbyId;
    if (!newName.trim()) return undefined;
    return act<number>('bo_add_hobby', { p_name: newName.trim(), p_emoji: emoji });
  }

  async function save() {
    const h = await ensureHobby();
    if (!h || !(amt > 0)) return;
    const ok = mode === 'sub'
      ? await act('bo_add_subscription', { p_hobby: h, p_title: note.trim() || 'Subscription', p_amount: amt, p_period: period }, `Allowance −${dec(cutPerDay)}/day from today`)
      : await act('bo_add_expense', { p_hobby: h, p_amount: amt, p_note: note }, `Allowance −${dec(cutPerDay)}/day from today`);
    if (ok !== undefined) { play('coin'); setMode(null); }
  }

  const activeSubs = s.subs.filter((x) => x.status === 'active');

  return (
    <>
      <div className="grid2" style={{ marginBottom: 14 }}>
        <button className="btn fire" onClick={() => open('spend')} data-tour="spend">+ Hobby spend</button>
        <button className="btn" onClick={() => open('sub')}>+ Subscription</button>
      </div>
      {toConfirm.map((x) => (
        <div className="banner" key={x.id}>
          <b>{who(x.from_user)?.name} says they paid you {inr(x.amount)}</b>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn sm fire" onClick={() => act('bo_confirm_settlement', { p_id: x.id, p_ok: true }, 'Confirmed')}>Got it</button>
            <button className="btn sm" onClick={() => act('bo_confirm_settlement', { p_id: x.id, p_ok: false }, 'Rejected')}>Not received</button>
          </div>
        </div>
      ))}

      <section className="card" data-tour="pool">
        <h3>This year’s cig money, moved into hobbies</h3>
        <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em' }}>{inr(s.year_spend)}</div>
        <div className="small muted" style={{ marginBottom: 10 }}>of a {inr(num(s.year.baseline) * num(s.year.price) * 365)} pool · cuts {dec(s.calc.spend_cut)} cigs a day</div>
        <div className="xpbar"><i style={{ width: `${Math.min(100, (num(s.year_spend) / Math.max(1, num(s.year.baseline) * num(s.year.price) * 365)) * 100)}%` }} /></div>
      </section>

      <button className="card" style={{ width: '100%', textAlign: 'left' }} onClick={() => setMode('goal')} data-tour="goal">
        <div className="row between"><h3 style={{ margin: 0 }}>Goal jar · ₹ not burned</h3><span className="small muted">Edit</span></div>
        {s.me.goal_amount ? (
          <>
            <div style={{ fontWeight: 700, margin: '6px 0 8px' }}>{s.me.goal_name || 'My goal'}: {inr(s.not_burned)} of {inr(s.me.goal_amount)} · {Math.round(goalPct * 100)}%</div>
            <div className="xpbar"><i style={{ width: `${goalPct * 100}%` }} /></div>
          </>
        ) : <div className="muted" style={{ marginTop: 6 }}>Point the money you don’t burn at something: a trip, a guitar, a gift.</div>}
      </button>

      <div className="section-title">Your new hobbies</div>
      <section className="card tight">
        <div className="list">
          {s.hobbies.length === 0 && <div className="muted small">Add your first spend to start a hobby.</div>}
          {s.hobbies.map((h) => (
            <div key={h.id}><div className="avatar">{h.emoji}</div><div className="grow"><div className="t">{h.name}</div>
              <div className="s">{routinesFor(h.name).length ? routinesFor(h.name).map((a) => `${repeatText(a)}${a.streak ? ` · ${a.streak}🔥` : ''}`).join(' / ') : `since ${dateOnly(h.created_at.slice(0, 10))} · no routine yet`}</div></div><b>{inr(h.spent)}</b></div>
          ))}
        </div>
      </section>

      <section className="card" data-tour="balances" style={{ marginTop: 14 }}>
        <h2>Who owes whom</h2>
        {s.balances.length === 0 && <div className="muted small">All square.</div>}
        {s.balances.map((b) => {
          const m = who(b.user_id), owesMe = num(b.amount) > 0;
          return (
            <div key={b.user_id} className="row" style={{ padding: '8px 0' }}>
              <div className="avatar sm"><Av v={m?.avatar} size={30} /></div>
              <div className="grow">{owesMe ? <><b>{m?.name}</b> owes you</> : <>You owe <b>{m?.name}</b></>}</div>
              <b style={{ color: owesMe ? 'var(--good)' : 'var(--bad)' }}>{inr(Math.abs(num(b.amount)))}</b>
              {!owesMe && <button className="btn sm fire" onClick={() => { setSettleWith(b.user_id); setSettleAmt(String(Math.abs(num(b.amount)))); setMode('settle'); }}>Settle</button>}
            </div>
          );
        })}
      </section>

      <div className="row between" style={{ margin: '22px 4px 10px' }}><div className="section-title" style={{ margin: 0 }}>Subscriptions</div>
        <button className="btn sm" onClick={() => open('sub')}>+ Add</button></div>
      <section className="card tight" data-tour="subs">
        <div className="list">
          {activeSubs.length === 0 && <div className="muted small">Monthly classes, memberships, apps. You’ll get a reminder 5 days before each renewal.</div>}
          {activeSubs.map((x) => (
            <div key={x.id} style={{ flexWrap: 'wrap' }}>
              <div className="grow"><div className="t">{hobbyName(x.hobby_id)?.emoji} {x.title}</div>
                <div className="s">{inr(x.amount)}/{x.period === 'month' ? 'mo' : 'yr'} · renews {dateOnly(x.period_end)}</div></div>
              <div className="seg" style={{ margin: 0, width: 170 }}>
                <button className={x.decision === 'continue' ? 'on' : ''} onClick={() => act('bo_sub_decide', { p_id: x.id, p_decision: 'continue' }, 'Will renew')}>Renew</button>
                <button className={x.decision === 'stop' ? 'on' : ''} onClick={() => act('bo_sub_decide', { p_id: x.id, p_decision: 'stop' }, 'Will end')}>End</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="section-title">Recent spends</div>
      <section className="card tight">
        <div className="list">
          {s.expenses.length === 0 && <div className="muted small">No spends yet.</div>}
          {s.expenses.map((e) => (
            <div key={e.id}>
              <div className="grow"><div className="t">{hobbyName(e.hobby_id)?.emoji} {e.note || hobbyName(e.hobby_id)?.name}</div>
                <div className="s">{dateOnly(e.spent_on)} · {e.kind === 'subscription' ? 'subscription' : e.kind === 'activity_share' ? 'plan share' : 'one-time'}</div></div>
              <b>{inr(e.amount)}</b>
              {e.spent_on === s.today && e.kind === 'one_time' && (
                <button className="btn sm" aria-label="Delete spend" onClick={() => act('bo_delete_expense', { p_id: e.id }, 'Deleted')}>✕</button>
              )}
            </div>
          ))}
        </div>
      </section>

      {(mode === 'spend' || mode === 'sub') && (
        <Sheet title={mode === 'sub' ? 'New subscription' : 'New hobby spend'} onClose={() => setMode(null)}>
          <div className="field"><span>Hobby</span>
            <div className="chips">
              {s.hobbies.map((h) => <button key={h.id} className={'chip' + (hobbyId === h.id ? ' on' : '')} onClick={() => setHobbyId(h.id)}>{h.emoji} {h.name}</button>)}
              <button className={'chip' + (hobbyId === 'new' ? ' on' : '')} onClick={() => setHobbyId('new')}>+ New hobby</button>
            </div>
          </div>
          {hobbyId === 'new' && (
            <>
              <label className="field"><span>New hobby name</span><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Bouldering" maxLength={40} /></label>
              <div className="field"><span>Icon</span><div className="emojis">{HOBBY_EMOJIS.map((x) => <button key={x} className={emoji === x ? 'on' : ''} onClick={() => setEmoji(x)}>{x}</button>)}</div></div>
            </>
          )}
          <label className="field"><span>Amount (₹)</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="4000" /></label>
          <label className="field"><span>{mode === 'sub' ? 'What is it?' : 'Note (optional)'}</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === 'sub' ? 'Guitar lessons' : 'Yamaha F310'} maxLength={60} /></label>
          {mode === 'sub' && (
            <div className="field"><span>Billed</span><div className="chips">
              <button className={'chip' + (period === 'month' ? ' on' : '')} onClick={() => setPeriod('month')}>Monthly</button>
              <button className={'chip' + (period === 'year' ? ' on' : '')} onClick={() => setPeriod('year')}>Yearly</button></div></div>
          )}
          <div className="banner small">{amt > 0 ? <>From today your allowance drops by <b>{dec(cutPerDay)}</b> a day ({inr(amt)} ÷ 365 ÷ {inr(s.year.price)}). Past days stay as they were.</> : 'Only spend on hobbies or activities that are new to you.'}</div>
          <button className="btn fire block" disabled={!(amt > 0) || (hobbyId === 'new' && !newName.trim())} onClick={save}>Save</button>
        </Sheet>
      )}

      {mode === 'settle' && settleWith && (
        <Sheet title={`Pay ${who(settleWith)?.name}`} onClose={() => setMode(null)}>
          <p className="muted small">Pay them outside the app (UPI, cash), then record it here. They’ll be asked to confirm.</p>
          <label className="field"><span>Amount paid (₹)</span><input inputMode="decimal" value={settleAmt} onChange={(e) => setSettleAmt(e.target.value.replace(/[^0-9.]/g, ''))} /></label>
          <button className="btn fire block" disabled={!(Number(settleAmt) > 0)} onClick={async () => {
            const ok = await act('bo_settle', { p_to: settleWith, p_amount: Number(settleAmt) }, 'Sent for confirmation');
            if (ok !== undefined) setMode(null);
          }}>I’ve paid {inr(Number(settleAmt) || 0)}</button>
        </Sheet>
      )}

      {mode === 'goal' && (
        <Sheet title="Goal jar" onClose={() => setMode(null)}>
          <label className="field"><span>Saving towards</span><input value={goalName} onChange={(e) => setGoalName(e.target.value)} placeholder="Goa trip" maxLength={40} /></label>
          <label className="field"><span>Target (₹)</span><input inputMode="numeric" value={goalAmt} onChange={(e) => setGoalAmt(e.target.value.replace(/[^0-9]/g, ''))} placeholder="25000" /></label>
          <p className="small muted">Fills with money not burned: what your old self would have smoked minus what you did, on every finished day.</p>
          <button className="btn fire block" onClick={async () => {
            const ok = await act('bo_update_profile', { p_name: null, p_avatar: null, p_sound: null, p_goal_name: goalName, p_goal_amount: Number(goalAmt) || null }, 'Goal saved');
            if (ok !== undefined) setMode(null);
          }}>Save goal</button>
        </Sheet>
      )}
    </>
  );
}
