import { useState } from 'react';
import { today } from '../engine/calendar';
import { SPARES, UNLIMITED_TIERS } from '../engine/specs';
import { TIERS, type Tier } from '../engine/types';
import { combine, formatTime, liveStreak, loadStats, type ModeStats } from '../game/stats';
import { Modal } from './Modal';
import { tierLabel } from './TierMark';

type Tab = 'daily' | 'hard' | 'unlimited';

export function StatsModal({ onClose, initial = 'daily' }: { onClose: () => void; initial?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);
  const [utier, setUtier] = useState<Tier | 'all'>('all');
  const all = loadStats();
  const dayN = today().number;
  const s: ModeStats =
    tab === 'unlimited' ? (utier === 'all' ? combine(TIERS.map((t) => all.unlimited[t])) : all.unlimited[utier]) : all[tab];
  const streak = tab === 'unlimited' ? s.currentStreak : liveStreak(s, dayN);
  const lost = s.played - s.won;
  const max = Math.max(1, ...s.dist, lost);

  return (
    <Modal title="Statistics" onClose={onClose}>
      <div className="tabs" role="tablist">
        {(['daily', 'hard', 'unlimited'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'is-on' : ''} onClick={() => setTab(t)}>
            {t === 'daily' ? 'Daily' : t === 'hard' ? 'Hard' : 'Unlimited'}
          </button>
        ))}
      </div>
      {tab === 'unlimited' && (
        <div className="subtabs">
          {(['all', ...UNLIMITED_TIERS] as const).map((t) => (
            <button key={t} className={utier === t ? 'is-on' : ''} onClick={() => setUtier(t)}>
              {t === 'all' ? 'All' : tierLabel(t)}
            </button>
          ))}
        </div>
      )}

      <dl className="stat-grid">
        <div>
          <dd>{s.played}</dd>
          <dt>Played</dt>
        </div>
        <div>
          <dd>{s.played ? Math.round((s.won / s.played) * 100) : 0}</dd>
          <dt>Win %</dt>
        </div>
        <div>
          <dd>{streak}</dd>
          <dt>{tab === 'unlimited' ? 'Run' : 'Streak'}</dt>
        </div>
        <div>
          <dd>{s.maxStreak}</dd>
          <dt>Best {tab === 'unlimited' ? 'run' : 'streak'}</dt>
        </div>
      </dl>

      <dl className="stat-line">
        <div>
          <dt>Average time</dt>
          <dd>{s.won ? formatTime(s.totalWinTime / s.won) : '–'}</dd>
        </div>
        <div>
          <dt>Average moves</dt>
          <dd>{s.won ? (s.totalWinMoves / s.won).toFixed(1) : '–'}</dd>
        </div>
        <div>
          <dt>Fewest moves</dt>
          <dd>{s.bestMoves ?? '–'}</dd>
        </div>
        <div>
          <dt>Fastest</dt>
          <dd>{s.bestTime !== null ? formatTime(s.bestTime) : '–'}</dd>
        </div>
        <div>
          <dt>Average spares used</dt>
          <dd>{s.won ? (s.dist.reduce((acc, v, i) => acc + v * i, 0) / s.won).toFixed(1) : '–'}</dd>
        </div>
        <div>
          <dt>Spotless solves</dt>
          <dd>{s.perfect}</dd>
        </div>
      </dl>

      <h3 className="dist-title">Spares used per solve</h3>
      <div className="dist">
        {s.dist.map((v, i) => (
          <div className="dist-row" key={i}>
            <span className="dist-key">{i === 0 ? 'None' : `${i} of ${SPARES}`}</span>
            <span className="dist-bar">
              <i style={{ width: `${Math.max(v ? 8 : 0, (v / max) * 100)}%` }} />
              <b>{v}</b>
            </span>
          </div>
        ))}
        <div className="dist-row is-lost">
          <span className="dist-key">Undone</span>
          <span className="dist-bar">
            <i style={{ width: `${Math.max(lost ? 8 : 0, (lost / max) * 100)}%` }} />
            <b>{lost}</b>
          </span>
        </div>
      </div>
      {s.played === 0 && <p className="muted center">Nothing here yet. Finish a board to start your record.</p>}
    </Modal>
  );
}
