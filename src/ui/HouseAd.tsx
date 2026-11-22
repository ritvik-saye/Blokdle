import { useEffect, useState } from 'react';
import { HOUSE_AD_SECONDS } from '../game/ads';
import { canPlayTier, hasUnlimited, PRICES } from '../game/billing';
import { Logo } from './Logo';
import { Modal } from './Modal';

/**
 * Blokdle's own ad, shown for a hint when no network ad is available.
 * It runs for a few seconds, then the hint can be claimed.
 */
export function HouseAd({ onDone, onClose, onSeePlans }: { onDone: () => void; onClose: () => void; onSeePlans: () => void }) {
  const [left, setLeft] = useState(HOUSE_AD_SECONDS);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);

  const ownsAll = canPlayTier('fiendish');
  const owns = hasUnlimited();

  return (
    <Modal title="A short ad for your hint" onClose={onClose}>
      <div className="house-ad">
        <span className="house-ad-tag">Ad</span>
        <div className="house-ad-card">
          <Logo small />
          {ownsAll ? (
            <>
              <h3>Thanks for playing Unlimited</h3>
              <p>Every level is yours. Share today’s board with a friend and see who fits it in fewer moves.</p>
            </>
          ) : owns ? (
            <>
              <h3>Ready for Hard in Unlimited?</h3>
              <p>269 of the most tangled boards we have, any time you want one. {PRICES.hard.price} once, yours forever.</p>
            </>
          ) : (
            <>
              <h3>Blokdle Unlimited</h3>
              <p>
                Over 800 verified boards whenever you want them. {PRICES.standard.price} once, or {PRICES.hard.price} with Hard included. No
                subscription.
              </p>
            </>
          )}
          {!ownsAll && (
            <button className="link-btn" onClick={onSeePlans}>
              See the plans
            </button>
          )}
        </div>
        <button className="btn btn-primary btn-wide" onClick={onDone} disabled={left > 0}>
          {left > 0 ? `Your hint in ${left}…` : 'Get my hint'}
        </button>
      </div>
    </Modal>
  );
}
