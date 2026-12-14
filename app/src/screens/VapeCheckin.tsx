import { useState } from 'react';
import { useApp } from '../ctx';
import { Sheet } from '../ui';
import { pct, num, play } from '../lib';

const LEVELS = [{ v: 100, l: 'Full' }, { v: 75, l: '¾' }, { v: 50, l: '½' }, { v: 25, l: '¼' }, { v: 0, l: 'Empty' }];

// "What's your vape at?" One check-in a day; usage = drop since the last one.
export function LevelPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <>
      <div className="vape-gauge" aria-hidden="true"><i style={{ height: `${value}%` }} /><span>{value}%</span></div>
      <input className="vape-slider" type="range" min={0} max={100} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Level left" />
      <div className="chips" style={{ justifyContent: 'center', marginTop: 8 }}>
        {LEVELS.map((x) => <button key={x.v} className={'chip' + (value === x.v ? ' on' : '')} onClick={() => onChange(x.v)}>{x.l}</button>)}
      </div>
      <p className="small muted" style={{ textAlign: 'center', margin: '8px 0 0' }}>If yours has a screen, use the % it shows. If not, best guess.</p>
    </>
  );
}

export function VapeCheckinSheet({ yesterday = false, onClose }: { yesterday?: boolean; onClose: () => void }) {
  const { s, act, toast } = useApp();
  const last = num(s.habit?.level ?? 100);
  const [level, setLevel] = useState(Math.max(0, Math.round((last - 10) / 5) * 5));
  const [fresh, setFresh] = useState(false);
  const used = fresh ? last + (100 - level) : last - level;
  const bad = !fresh && level > last;
  return (
    <Sheet title={yesterday ? 'What was your vape at last night?' : 'What’s your vape at?'} onClose={onClose}>
      <LevelPicker value={level} onChange={setLevel} />
      <label className="row" style={{ gap: 10, margin: '16px 2px 10px' }}>
        <button className={'switch' + (fresh ? ' on' : '')} role="switch" aria-checked={fresh} onClick={() => setFresh((v) => !v)}><i /></button>
        <span>I started a new one{fresh ? ' (the slider is the new one)' : ''}</span>
      </label>
      <div className="banner small" style={{ textAlign: 'center' }}>
        {bad ? `That’s more than last time (${pct(last)}). Started a new one? Flip the switch.` : <>Last check-in: {pct(last)} · used since then: <b>{pct(Math.max(0, used))}</b></>}
      </div>
      <button className="btn fire block" disabled={bad} onClick={async () => {
        const u = await act<number>('bo_vape_checkin', { p_level: level, p_new: fresh, p_yesterday: yesterday });
        if (u === undefined) return;
        play('tap'); toast(yesterday ? `Last night saved · ${pct(num(u))} used` : `Checked in · ${pct(num(u))} used`, yesterday ? undefined : () => void act('bo_vape_undo', {}, 'Undone'));
        onClose();
      }}>Save</button>
    </Sheet>
  );
}
