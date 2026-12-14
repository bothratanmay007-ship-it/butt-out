import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../ctx';
import { timeAgo, play } from '../lib';

type Req = { user_id: string; name: string; email: string | null; at: string; invited_by_name: string | null; mine: boolean };

// Pending "ask to join" requests, with Approve / Decline. Any member can decide.
export default function JoinRequests() {
  const { s, api, act } = useApp();
  void s;
  const [reqs, setReqs] = useState<Req[]>([]);
  const load = useCallback(() => {
    if (api.demo) return;
    void api.call<Req[]>('bo_join_requests').then((r) => setReqs(r ?? [])).catch(() => undefined);
  }, [api]);
  useEffect(() => { load(); }, [load, s.notifications.length]);
  if (!reqs.length) return null;
  return (
    <>
      {reqs.map((r) => (
        <div className="banner join-req" key={r.user_id}>
          <div className="row" style={{ gap: 10 }}>
            <span style={{ fontSize: 26 }}>👋</span>
            <div className="grow"><b>{r.name} wants to join</b>
              <div className="small muted">{r.mine ? 'From your invite link' : r.invited_by_name ? `Invited by ${r.invited_by_name}` : 'No invite link'} · {r.email ?? 'Google account'} · {timeAgo(r.at)} ago</div></div>
          </div>
          <div className="grid2" style={{ marginTop: 10 }}>
            <button className="btn sm fire" onClick={async () => { const ok = await act('bo_decide_join', { p_user: r.user_id, p_approve: true }, `${r.name} approved. Their screen moves on to setup.`); if (ok !== undefined) { play('win'); load(); } }}>Approve</button>
            <button className="btn sm" onClick={async () => { const ok = await act('bo_decide_join', { p_user: r.user_id, p_approve: false }, 'Declined'); if (ok !== undefined) load(); }}>Decline</button>
          </div>
        </div>
      ))}
    </>
  );
}
