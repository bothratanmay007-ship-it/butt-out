import { useEffect, useRef, useState } from 'react';
import { useApp, type Game } from './ctx';
import { play, music } from './lib';

type G = null | Game;

export default function Craving({ onClose, game: startGame, practice }: { onClose: () => void; game?: Game; practice?: boolean }) {
  const { act, toast } = useApp();
  const [left, setLeft] = useState(180);
  const [game, setGame] = useState<G>(startGame ?? null);
  const [played, setPlayed] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => { const t = setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000); return () => clearInterval(t); }, []);
  // Music follows the screen: calm while choosing and breathing, upbeat for Reflex and Memory, off at the decision.
  useEffect(() => {
    music(game === 'react' || game === 'memory' ? 'upbeat' : played && !game ? null : 'calm');
  }, [game, played]);
  useEffect(() => () => music(null), []);
  const pick = (g: Game) => { play('start'); setGame(g); };
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  async function finishGame(name: string) {
    if (name === 'breathe') play('fanfare'); else play('tap');
    if (!practice) { setPlayed(name); setGame(null); return; }
    const xp = await act<number>('bo_craving', { p_beaten: false, p_game: name });
    if (Number(xp) > 0) setTimeout(() => play('coin'), 900);
    toast(Number(xp) > 0 ? `+${xp} XP · come back tomorrow for more` : 'Played · game XP is once a day, see you tomorrow');
    onClose();
  }

  async function finish(beaten: boolean) {
    const xp = await act<number>('bo_craving', { p_beaten: beaten, p_game: played });
    music(null);
    if (beaten) play('level');
    setDone(true);
    setTimeout(onClose, beaten ? 1600 : 300);
    return xp;
  }

  if (done) return (
    <div className="moment"><div className="inner"><div className="bignum">💪</div><h1>Craving beaten</h1><p>XP added. That’s one that didn’t happen.</p></div></div>
  );

  return (
    <div className="game" role="dialog" aria-label="Craving mode">
      <div className="row between"><button className="btn sm" onClick={onClose}>Close</button>
        {!practice && <span className="pill fire" aria-live="polite">{mm}</span>}</div>
      {!game && !played && (
        <div style={{ marginTop: 20 }}>
          <h1 style={{ fontSize: 30, margin: '0 0 6px' }}>Ride it out</h1>
          <p className="muted" style={{ marginTop: 0 }}>Most cravings fade within a few minutes. Pick a game; each one is about a minute.</p>
          <div style={{ display: 'grid', gap: 12, marginTop: 18 }}>
            <button className="card row" style={{ textAlign: 'left', margin: 0 }} onClick={() => pick('breathe')}><span style={{ fontSize: 30 }}>🌬️</span><div><b>Breathe</b><div className="small muted">Follow the circle for 6 slow breaths</div></div></button>
            <button className="card row" style={{ textAlign: 'left', margin: 0 }} onClick={() => pick('react')}><span style={{ fontSize: 30 }}>⚡</span><div><b>Reflex</b><div className="small muted">Tap the instant it turns orange, 5 rounds</div></div></button>
            <button className="card row" style={{ textAlign: 'left', margin: 0 }} onClick={() => pick('memory')}><span style={{ fontSize: 30 }}>🧠</span><div><b>Memory</b><div className="small muted">Find the 6 pairs</div></div></button>
          </div>
          <button className="btn ghost block" style={{ marginTop: 18 }} onClick={() => { play('tap'); setPlayed('none'); }}>Skip the game</button>
        </div>
      )}
      {game === 'breathe' && <Breathe onDone={() => finishGame('breathe')} />}
      {game === 'react' && <Reflex onDone={() => finishGame('reflex')} />}
      {game === 'memory' && <Memory onDone={() => finishGame('memory')} />}
      {!game && played && (
        <div style={{ marginTop: 'auto', marginBottom: 'auto', textAlign: 'center' }}>
          <h1 style={{ fontSize: 30 }}>Still want one?</h1>
          <p className="muted">Be honest. Either way, nice work stopping to check.</p>
          <div style={{ display: 'grid', gap: 12, marginTop: 20 }}>
            <button className="btn fire block" onClick={() => finish(true)}>Nope, craving beaten</button>
            <button className="btn block" onClick={() => finish(false)}>Yes, I’ll have one</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Breathe({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState(0);
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    if (phase >= 12) { cb.current(); return; }
    play(phase % 2 === 0 ? 'inhale' : 'exhale');
    const t = setTimeout(() => setPhase((p) => p + 1), 4000);
    return () => clearTimeout(t);
  }, [phase]);
  const inhale = phase % 2 === 0;
  return (
    <div style={{ textAlign: 'center', marginTop: 40 }}>
      <div className="breath" style={{ transform: `scale(${inhale ? 1.15 : 0.7})` }}>{inhale ? 'Breathe in' : 'Breathe out'}</div>
      <p className="muted">Breath {Math.floor(phase / 2) + 1} of 6</p>
    </div>
  );
}

function Reflex({ onDone }: { onDone: () => void }) {
  const [round, setRound] = useState(0);
  const [state, setState] = useState<'wait' | 'go' | 'early' | 'hit'>('wait');
  const [times, setTimes] = useState<number[]>([]);
  const t0 = useRef(0);
  useEffect(() => { if (round === 5) { music(null); play('fanfare'); } }, [round]);
  useEffect(() => {
    if (round >= 5) return;
    setState('wait');
    const t = setTimeout(() => { t0.current = performance.now(); setState('go'); play('go'); }, 1200 + Math.random() * 2200);
    return () => clearTimeout(t);
  }, [round]);
  if (round >= 5) {
    const avg = Math.round(times.reduce((a, b) => a + b, 0) / Math.max(1, times.length));
    return (
      <div style={{ textAlign: 'center', marginTop: 60 }}>
        <div style={{ fontSize: 56, fontWeight: 850 }}>{avg} ms</div><p className="muted">average reaction</p>
        <button className="btn fire block" onClick={onDone}>Done</button>
      </div>
    );
  }
  const tap = () => {
    if (state === 'go') { const ms = performance.now() - t0.current; setTimes((v) => [...v, ms]); setState('hit'); play(ms < 300 ? 'match' : 'hit'); setTimeout(() => setRound((r) => r + 1), 600); }
    else if (state === 'wait') { play('fail'); setState('early'); setTimeout(() => setState((st) => (st === 'early' ? 'wait' : st)), 700); }
  };
  return (
    <>
      <p className="muted" style={{ textAlign: 'center' }}>Round {round + 1} of 5</p>
      <button className="react-pad" onPointerDown={tap}
        style={{ background: state === 'go' ? 'var(--fire)' : state === 'early' ? 'var(--bad)' : state === 'hit' ? 'var(--good)' : 'var(--card2)', color: state === 'wait' ? 'var(--ink)' : '#fff' }}>
        {state === 'go' ? 'TAP!' : state === 'early' ? 'Too soon' : state === 'hit' ? `${Math.round(times.at(-1) ?? 0)} ms` : 'Wait for orange…'}
      </button>
    </>
  );
}

const FACES = ['🎸', '🏊', '🧗', '🎨', '🥾', '🎧'];
function Memory({ onDone }: { onDone: () => void }) {
  const [cards] = useState(() => [...FACES, ...FACES].map((f, i) => ({ f, k: i })).sort(() => Math.random() - 0.5));
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  useEffect(() => {
    if (open.length !== 2) return;
    const [a, b] = open;
    const t = setTimeout(() => {
      if (cards[a].f === cards[b].f) { setFound((v) => [...v, cards[a].f]); play('match'); } else play('miss');
      setOpen([]);
    }, 650);
    return () => clearTimeout(t);
  }, [open, cards]);
  const all = found.length === FACES.length;
  useEffect(() => { if (all) { music(null); setTimeout(() => play('fanfare'), 300); } }, [all]);
  if (all) return (
    <div style={{ textAlign: 'center', marginTop: 60 }}><div style={{ fontSize: 56, fontWeight: 850 }}>{moves}</div><p className="muted">moves</p>
      <button className="btn fire block" onClick={onDone}>Done</button></div>
  );
  return (
    <>
      <p className="muted" style={{ textAlign: 'center' }}>{found.length} of 6 pairs · {moves} moves</p>
      <div className="mem">
        {cards.map((c, i) => {
          const up = open.includes(i) || found.includes(c.f);
          return <button key={c.k} className={(up ? 'up' : '') + (found.includes(c.f) ? ' done' : '')} aria-label={up ? c.f : 'hidden card'}
            onClick={() => { if (up || open.length === 2) return; play('flip'); setOpen((v) => [...v, i]); if (open.length === 1) setMoves((m) => m + 1); }}>
            {up ? c.f : ''}</button>;
        })}
      </div>
    </>
  );
}
