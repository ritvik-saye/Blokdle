import { TIERS, type Tier } from '../engine/types';

const LABEL: Record<Tier, string> = { gentle: 'Gentle', steady: 'Steady', tricky: 'Tricky', fiendish: 'Fiendish' };
export const tierLabel = (t: Tier) => LABEL[t];

/** Four little squares, filled up to the tier. */
export function TierMark({ tier, showLabel = true }: { tier: Tier; showLabel?: boolean }) {
  const n = TIERS.indexOf(tier) + 1;
  return (
    <span className={`tier tier-${tier}`} aria-label={`Difficulty: ${LABEL[tier]}`}>
      <span className="tier-squares" aria-hidden>
        {TIERS.map((t, i) => (
          <i key={t} className={i < n ? 'on' : ''} />
        ))}
      </span>
      {showLabel && <span className="tier-label">{LABEL[tier]}</span>}
    </span>
  );
}
