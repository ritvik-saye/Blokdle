import { useCallback, useEffect, useState } from 'react';
import { today, WEEKDAYS, type DayInfo } from '../engine/calendar';
import type { Puzzle } from '../engine/types';
import { newGame, type GameState, type Mode } from '../game/rules';
import { loadDay } from '../game/sources';
import { formatTime, liveStreak, loadStats } from '../game/stats';
import { savedGame } from '../game/useSession';
import { Board } from './Board';
import { Countdown } from './Countdown';
import { Icon } from './Icons';
import { Logo } from './Logo';
import { TierMark } from './TierMark';
import type { Tier } from '../engine/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

interface Props {
  onPlay: (mode: Mode, tier?: Tier) => void;
  onHelp: () => void;
  onStats: () => void;
  unlimitedTier: Tier;
  unlimitedLocked: boolean;
  onCookies: () => void;
}

function useDayPuzzle(mode: 'daily' | 'hard', day: DayInfo) {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  useEffect(() => {
    let live = true;
    loadDay(mode, day.number)
      .then(({ puzzle: p }) => live && setPuzzle(p))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [mode, day.number]);
  return puzzle;
}

function statusLine(g: GameState | null, total: number | undefined) {
  if (!g) return null;
  if (g.status === 'won') return `Solved in ${formatTime(g.elapsed)} · ${g.moves ?? 0} moves`;
  if (g.status === 'lost') return 'You gave up on today’s board';
  const placed = g.at.filter(Boolean).length;
  return placed > 0 ? `In progress · ${placed} of ${total ?? '?'} placed` : null;
}

export function Home({ onPlay, onHelp, onStats, onCookies, unlimitedTier, unlimitedLocked }: Props) {
  const [day, setDay] = useState(() => today());
  const rollover = useCallback(() => setDay(today()), []);
  const daily = useDayPuzzle('daily', day);
  const hard = useDayPuzzle('hard', day);
  const dGame = savedGame('daily', day.number);
  const kGame = savedGame('hard', day.number);
  const stats = loadStats();
  const streak = liveStreak(stats.daily, day.number);
  const hardStreak = liveStreak(stats.hard, day.number);
  const date = new Date();
  const dailyDone = dGame?.status === 'won' || dGame?.status === 'lost';
  const cell = daily ? Math.max(18, Math.min(34, Math.floor(Math.min(window.innerWidth - 40, 360) / daily.w))) : 30;

  return (
    <main className="home">
      <header className="home-head">
        <Logo />
        <div className="home-tools">
          <button className="icon-btn" onClick={onHelp} aria-label="How to play">
            <Icon name="help" />
          </button>
          <button className="icon-btn" onClick={onStats} aria-label="Statistics">
            <Icon name="stats" />
          </button>
        </div>
      </header>

      <p className="tagline">
        Same board, same eight blocks, every day. Only the three grey blockers move. <em>There’s exactly one way it all fits.</em>
      </p>

      <section className="today" aria-labelledby="today-title">
        <div className="today-meta">
          <span className="kicker">
            {WEEKDAYS[day.weekday]}, {date.getDate()} {MONTHS[date.getMonth()]}
          </span>
          <h1 id="today-title">
            No.&nbsp;{day.number}
          </h1>
          {daily && (
            <span className="today-spec">
              <TierMark tier={daily.rating.tier} />
              <span>
                {daily.w}×{daily.h} · {daily.pieces.length} pieces
              </span>
            </span>
          )}
        </div>

        <button className="today-board" onClick={() => onPlay('daily')} aria-label="Open today's board">
          {daily ? (
            <Board puzzle={daily} game={dGame ?? newGame(daily, 'daily')} cell={cell} reveal={dGame?.status === 'lost' && dGame.revealed === true} dim={!dailyDone && !dGame?.landed.length} />
          ) : (
            <div className="board-skeleton" style={{ width: cell * 8, height: cell * 8 }} />
          )}
        </button>

        <div className="today-cta">
          <button className="btn btn-primary btn-big" onClick={() => onPlay('daily')}>
            {dailyDone ? 'See today’s board' : dGame?.landed.length ? 'Continue' : 'Play today’s board'}
          </button>
          <p className="today-status">{statusLine(dGame, daily?.pieces.length) ?? 'No limits. Move blocks as often as you like. One answer.'}</p>
        </div>
      </section>

      <div className="ledger">
        <div>
          <span className="ledger-num">{streak}</span>
          <span className="ledger-label">day streak</span>
        </div>
        <div>
          <span className="ledger-num">{stats.daily.played ? `${Math.round((stats.daily.won / stats.daily.played) * 100)}%` : '–'}</span>
          <span className="ledger-label">solved</span>
        </div>
        <div>
          <span className="ledger-num ledger-time">
            <Countdown onRollover={rollover} />
          </span>
          <span className="ledger-label">until the next board</span>
        </div>
      </div>

      <nav className="modes" aria-label="Other modes">
        <button className="mode-row mode-hard" onClick={() => onPlay('hard')}>
          <span className="mode-glyph" aria-hidden>
            <svg viewBox="0 0 24 24">
              <path d="M7 4c-3 3-3 7 0 10l3 3M17 20c3-3 3-7 0-10l-3-3M7 14c2 2 8 2 10-4M7 10c2-6 8-6 10-4" />
            </svg>
          </span>
          <span className="mode-text">
            <strong>Hard</strong>
            <span>
              {kGame?.status === 'won'
                ? `Untied in ${formatTime(kGame.elapsed)}${hardStreak > 1 ? ` · ${hardStreak} in a row` : ''}`
                : kGame?.status === 'lost'
                  ? 'You gave up on this one. A new one at midnight.'
                  : 'Same blocks, the most tangled layout of the day.'}
            </span>
          </span>
          {hard && <TierMark tier={hard.rating.tier} showLabel={false} />}
          <Icon name="arrow" size={18} />
        </button>
        <button className="mode-row mode-unlimited" onClick={() => onPlay('unlimited', unlimitedTier)}>
          <span className="mode-glyph" aria-hidden>
            <svg viewBox="0 0 24 24">
              <path d="M4 12c0-3 2-5 4.5-5S12 9 12 12s1.5 5 3.5 5S20 15 20 12s-2-5-4.5-5S12 9 12 12s-1.5 5-3.5 5S4 15 4 12z" />
            </svg>
          </span>
          <span className="mode-text">
            <strong>Unlimited</strong>
            <span>Fresh blocker layouts whenever you want them: Steady, Tricky or Hard.</span>
          </span>
          {unlimitedLocked ? <span className="price-tag">from $9 · lifetime</span> : <Icon name="arrow" size={18} />}
        </button>
      </nav>

      <footer className="home-foot">
        <p>New blockers every midnight, your time. Mondays are steady, the week gets trickier, and Sundays are fiendish.</p>
        <p className="legal-links">
          <a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a> ·{' '}
          <button className="link-inline" onClick={onCookies}>
            Cookie choices
          </button>
        </p>
      </footer>
    </main>
  );
}
