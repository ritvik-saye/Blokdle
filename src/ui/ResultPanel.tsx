import { useEffect, useState } from 'react';
import type { DayInfo } from '../engine/calendar';
import { UNLIMITED_TIERS } from '../engine/specs';
import type { Puzzle, Tier } from '../engine/types';
import { isSpotless, type GameState, type Mode } from '../game/rules';
import { pieceGlyph, shareText } from '../game/share';
import { formatTime } from '../game/stats';
import { betterThanPercent, communityEnabled, fetchStats, levelKey, submitResult, type CommunityStats } from '../game/community';
import { savedGame } from '../game/useSession';
import { Countdown } from './Countdown';
import { Icon } from './Icons';
import { tierLabel } from './TierMark';

interface Props {
  puzzle: Puzzle;
  game: GameState;
  mode: Mode;
  tier: Tier;
  day: DayInfo | null;
  onWalkthrough?: () => void;
  onReveal: () => void;
  onNext: () => void;
  onPlay: (mode: Mode, tier?: Tier) => void;
  onStats: () => void;
}

const GLYPH_CLASS: Record<string, string> = {
  '🟩': 'g-clean',
  '🟨': 'g-one',
  '🟧': 'g-two',
  '🟥': 'g-three',
  '💡': 'g-hint',
  '⬛': 'g-miss',
};

export function ResultPanel({ puzzle, game, mode, tier, day, onWalkthrough, onReveal, onNext, onPlay, onStats }: Props) {
  const [copied, setCopied] = useState<'copied' | 'shared' | 'failed' | null>(null);
  const won = game.status === 'won';
  const level = levelKey(mode, puzzle.id, day?.number);
  const [community, setCommunity] = useState<CommunityStats | null | 'loading'>(() =>
    communityEnabled() && level ? 'loading' : null,
  );

  // Add this solve to everyone's totals, then compare.
  useEffect(() => {
    if (!level || !communityEnabled()) return;
    let live = true;
    (async () => {
      if (won) await submitResult({ level, moves: game.moves ?? 0, timeMs: game.elapsed, hints: game.hintsUsed });
      const s = await fetchStats(level, won ? (game.moves ?? 0) : Number.MAX_SAFE_INTEGER, won ? game.elapsed : Number.MAX_SAFE_INTEGER);
      if (live) setCommunity(s);
    })();
    return () => {
      live = false;
    };
  }, [level, won]); // eslint-disable-line react-hooks/exhaustive-deps
  const spotless = isSpotless(puzzle, game);

  const revealed = game.revealed === true;
  const headline = won ? (spotless ? 'Spotless.' : 'Perfect fit.') : revealed ? 'Here’s how it fits.' : 'You gave up.';
  const sub = won
    ? spotless
      ? 'Every block placed once, never moved.'
      : 'Every block in its place.'
    : revealed
      ? 'The faded blocks show where everything belonged.'
      : 'The answer is still hidden. Only look if you want to.';

  const share = async () => {
    const text = shareText({
      puzzle,
      game,
      mode,
      dayNumber: day?.number,
      weekday: day?.weekday,
      tier,
      url: window.location.origin + window.location.pathname,
    });
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ text });
        setCopied('shared');
      } else {
        await navigator.clipboard.writeText(text);
        setCopied('copied');
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(text);
        setCopied('copied');
      } catch {
        setCopied('failed');
      }
    }
    window.setTimeout(() => setCopied(null), 2400);
  };

  const otherDaily = mode === 'daily' ? 'hard' : mode === 'hard' ? 'daily' : null;
  const otherDone = otherDaily && day ? savedGame(otherDaily, day.number)?.status : undefined;

  return (
    <section className={`result ${won ? 'is-won' : 'is-lost'}`} aria-live="polite">
      <h2 className="result-head">{headline}</h2>
      <p className="result-sub">{sub}</p>

      <dl className="result-facts">
        <div>
          <dt>Time</dt>
          <dd>{formatTime(game.elapsed)}</dd>
        </div>
        <div>
          <dt>Moves</dt>
          <dd>
            {game.moves ?? 0}
            <small>/{puzzle.pieces.length}</small>
          </dd>
        </div>
        <div>
          <dt>Hints</dt>
          <dd>{game.hintsUsed}</dd>
        </div>
      </dl>

      {community && (
        <div className="community" aria-live="polite">
          {community === 'loading' ? (
            <p className="community-loading">Comparing with other players…</p>
          ) : (
            <>
              {won && (
                <p className="community-rank">
                  {betterThanPercent(community) === null ? (
                    <>You’re the first to finish this one!</>
                  ) : (
                    <>
                      Better than <b>{betterThanPercent(community)}%</b> of players
                    </>
                  )}
                </p>
              )}
              <p className="community-avg">
                Average <b>{community.avgMoves.toFixed(1)}</b> moves · {community.players.toLocaleString()}{' '}
                {community.players === 1 ? 'player' : 'players'} finished
              </p>
            </>
          )}
        </div>
      )}

      <div className="glyphs" aria-label="Your piece-by-piece result">
        {puzzle.pieces.map((_, i) => (
          <span key={i} className={`glyph ${GLYPH_CLASS[pieceGlyph(game, i)]}`} style={{ animationDelay: `${i * 45}ms` }} />
        ))}
      </div>

      {!won && !revealed && (
        <div className="result-actions reveal-row">
          <button className="btn" onClick={onReveal}>
            <Icon name="eye" size={18} />
            Show the answer
          </button>
        </div>
      )}

      <div className="result-actions">
        {mode !== 'practice' && (
        <button className="btn btn-primary" onClick={share}>
          <Icon name="share" size={18} />
          {copied === 'copied' ? 'Copied' : copied === 'shared' ? 'Shared' : copied === 'failed' ? 'Could not copy' : 'Share result'}
        </button>
        )}
        {onWalkthrough && (
          <button className="btn" onClick={onWalkthrough}>
            How it fits
          </button>
        )}
      </div>

      {mode === 'practice' ? (
        <div className="result-next">
          <p className="next-line">That’s the whole idea. The real boards are bigger, and every one has exactly one answer.</p>
          <button className="btn btn-primary btn-wide" onClick={() => onPlay('daily')}>
            Play today’s board
            <Icon name="arrow" size={18} />
          </button>
        </div>
      ) : mode === 'unlimited' ? (
        <div className="result-next">
          <button className="btn btn-primary btn-wide" onClick={onNext}>
            Next board
            <Icon name="arrow" size={18} />
          </button>
          <div className="tier-switch" role="radiogroup" aria-label="Difficulty for the next board">
            {UNLIMITED_TIERS.map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={t === tier}
                className={t === tier ? 'is-on' : ''}
                onClick={() => (t === tier ? onNext() : onPlay('unlimited', t))}
              >
                {tierLabel(t)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="result-next">
          <p className="next-line">
            Next {mode === 'hard' ? 'Hard' : 'board'} in <Countdown />
          </p>
          <div className="result-links">
            {otherDaily && otherDone !== 'won' && otherDone !== 'lost' && (
              <button className={`link-btn ${otherDaily === 'hard' ? 'to-hard' : ''}`} onClick={() => onPlay(otherDaily)}>
                {otherDaily === 'hard' ? 'Try today’s Hard' : 'Play today’s board'}
                <Icon name="arrow" size={16} />
              </button>
            )}
            <button className="link-btn" onClick={() => onPlay('unlimited')}>
              Keep going in Unlimited
              <Icon name="arrow" size={16} />
            </button>
            <button className="link-btn" onClick={onStats}>
              Your statistics
              <Icon name="arrow" size={16} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
