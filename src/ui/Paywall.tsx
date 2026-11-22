import { useState } from 'react';
import { currentEntitlement, devUnlock, paymentsConfigured, PRICES, startCheckout, type Plan } from '../game/billing';
import { Modal } from './Modal';

/** The Unlimited paywall: $9 for Unlimited, $16 for Unlimited + Hard. Both one-time. */
export function Paywall({ suggest = 'standard', onClose, onUnlocked }: { suggest?: Plan; onClose: () => void; onUnlocked: () => void }) {
  const owned = currentEntitlement()?.plan ?? null;
  const [plan, setPlan] = useState<Plan>(owned === 'standard' ? 'hard' : suggest);
  const [error, setError] = useState<string | null>(null);
  const configured = paymentsConfigured(plan);

  const buy = () => {
    setError(null);
    try {
      startCheckout(plan);
    } catch {
      setError('Checkout isn’t available right now. Please try again later.');
    }
  };

  return (
    <Modal title={owned ? 'Unlock Hard in Unlimited' : 'Unlock Unlimited'} onClose={onClose}>
      <div className="paywall">
        <p className="paywall-lead">Play as many boards as you like, whenever you like, at the level you choose. Pay once, keep it forever.</p>
        <ul className="paywall-perks">
          <li>Over 800 verified boards, every one with exactly one solution</li>
          <li>Steady and Tricky levels, plus Hard with the bigger plan</li>
          <li>Its own stats, best times and fewest moves</li>
          <li>Daily and Hard stay free, forever</li>
        </ul>

        <div className="plans" role="radiogroup" aria-label="Choose a plan">
          {(['standard', 'hard'] as Plan[]).map((p) => {
            const have = owned === p || (owned === 'hard' && p === 'standard');
            return (
              <button
                key={p}
                role="radio"
                aria-checked={plan === p}
                disabled={have}
                className={`plan${plan === p ? ' is-on' : ''}`}
                onClick={() => setPlan(p)}
              >
                {p === 'hard' && !have && <span className="plan-flag">Everything</span>}
                <span className="plan-name">{PRICES[p].label}</span>
                <span className="plan-price">{PRICES[p].price}</span>
                <span className="plan-period">{have ? 'You have this' : PRICES[p].period}</span>
                <span className="plan-blurb">{PRICES[p].blurb}</span>
              </button>
            );
          })}
        </div>

        {configured ? (
          <button className="btn btn-primary btn-wide btn-big" onClick={buy}>
            Continue to payment · {PRICES[plan].price}
          </button>
        ) : (
          <p className="paywall-note">Checkout isn’t set up yet on this site.</p>
        )}
        {error && <p className="paywall-error">{error}</p>}

        {import.meta.env.DEV && (
          <button
            className="btn btn-wide dev-unlock"
            onClick={() => {
              devUnlock(plan);
              onUnlocked();
            }}
          >
            Dev only: simulate buying {PRICES[plan].label}
          </button>
        )}

        <p className="paywall-fine">
          Payments are processed securely by Stripe. One payment, no subscription, nothing renews. By buying you agree to the{' '}
          <a href="/terms.html">terms</a>.
        </p>
      </div>
    </Modal>
  );
}
