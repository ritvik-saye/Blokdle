import { useEffect, useState } from 'react';
import { msUntilNextDay } from '../engine/calendar';

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** Live countdown to local midnight. Calls onRollover once the day turns. */
export function Countdown({ onRollover }: { onRollover?: () => void }) {
  const [ms, setMs] = useState(() => msUntilNextDay());
  useEffect(() => {
    let prev = msUntilNextDay();
    const t = window.setInterval(() => {
      const next = msUntilNextDay();
      // When the clock passes midnight the remaining time jumps back up to ~24h.
      if (next > prev + 1000) onRollover?.();
      prev = next;
      setMs(next);
    }, 1000);
    return () => window.clearInterval(t);
  }, [onRollover]);
  return (
    <time className="countdown" aria-label="Time until the next puzzle">
      {fmt(ms)}
    </time>
  );
}
