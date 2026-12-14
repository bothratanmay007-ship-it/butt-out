import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../ctx';
import { Av } from '../ui';
import { inr, timeAgo, play } from '../lib';

type H = { id: number; user_id: string; name: string; emoji: string; created_at: string; disputed: boolean; spent: number;
  flags: number; needed: number; mine: boolean; flagged_by_me: boolean };

// New hobbies from the last 30 days. Friends can say "Not new?"; a majority cancels the hobby's spending.
export default function HobbyChecks() {
  const { api, act, who, s } = useApp();
  const [list, setList] = useState<H[]>([]);
  const load = useCallback(() => { void api.call<H[]>('bo_hobby_checks').then((r) => setList(r ?? [])).catch(() => undefined); }, [api]);
  useEffect(() => { load(); }, [load, s.feed.length]);
  if (!list.length) return null;
  return (
    <section className="card tight" data-tour="hobbycheck">
      <div style={{ padding: '12px 18px 2px' }}><h3 style={{ margin: 0 }}>New hobbies this month</h3>
        <div className="small muted" style={{ marginTop: 4 }}>Only new things count. If you know a friend already did this, tap “Not new?”. If most of the squad agrees, its spending stops counting.</div></div>
      <div className="list">
        {list.map((h) => {
          const m = who(h.user_id);
          return (
            <div key={h.id}>
              <div className="avatar sm"><Av v={m?.avatar} size={30} /></div>
              <div className="grow"><div className="t">{h.emoji} {h.name}{h.disputed ? '' : ''}</div>
                <div className="s">{h.mine ? 'You' : m?.name} · {inr(h.spent)} · {timeAgo(h.created_at)} ago
                  {h.disputed ? ' · marked not new' : h.flags > 0 ? ` · ${h.flags} of ${h.needed} say not new` : ''}</div></div>
              {h.disputed ? <span className="pill bad">Not new</span>
                : h.mine ? (h.flags > 0 ? <span className="pill bad">{h.flags} 🤨</span> : <span className="pill">Yours</span>)
                : <button className={'btn sm' + (h.flagged_by_me ? ' danger' : '')} onClick={async () => {
                    const r = await act<{ disputed: boolean }>('bo_flag_hobby', { p_hobby: h.id, p_flag: !h.flagged_by_me },
                      h.flagged_by_me ? 'Flag removed' : undefined);
                    if (r && r.disputed) play('low'); else play('tap'); load();
                  }}>{h.flagged_by_me ? 'Undo 🤨' : 'Not new? 🤨'}</button>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
