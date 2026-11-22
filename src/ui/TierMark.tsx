import { TIERS, type Tier } from '../engine/types';

const LABEL: Record<Tier, string> = { gentle: 'Gentle', steady: 'Steady', tricky: 'Tricky', fiendish: 'Fiendish' };
export const tierLabel = (t: Tier) => LABEL[t];
/** Unlimited's top level is the Hard pool, so it's called Hard there. */
export const unlimitedLabel = (t: Tier) => (t === 'fiendish' ? 'Hard' : LABEL[t]);

/** Four little squares, filled up to the tier. */
export function TierMark({ tier, showLabel = true, label = LABEL[tier] }: { tier: Tier; showLabel?: boolean; label?: string }) {
  const n = TIERS.indexOf(tier) + 1;
  return (
    <span className={`tier tier-${tier}`} aria-label={`Difficulty: ${label}`}>
      <span className="tier-squares" aria-hidden>
        {TIERS.map((t, i) => (
          <i key={t} className={i < n ? 'on' : ''} />
        ))}
      </span>
      {showLabel && <span className="tier-label">{label}</span>}
    </span>
  );
}
