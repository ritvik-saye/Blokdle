import { useState } from 'react';
import { devUnlock, paymentsConfigured, PRICES, startCheckout, type Plan } from '../game/billing';
import { Modal } from './Modal';

/** The Unlimited paywall: $2 a month or $10 for life. */
export function Paywall({ onClose, onUnlocked }: { onClose: () => void; onUnlocked: () => void }) {
  const [plan, setPlan] = useState<Plan>('lifetime');
  const [error, setError] = useState<string | null>(null);
  const configured = paymentsConfigured();

  const buy = () => {
    setError(null);
    try {
      startCheckout(plan);
    } catch {
      setError('Checkout isn’t available right now. Please try again later.');
    }
  };

  return (
    <Modal title="Unlock Unlimited" onClose={onClose}>
      <div className="paywall">
        <p className="paywall-lead">Play as many boards as you like, whenever you like, at the difficulty you choose.</p>
        <ul className="paywall-perks">
          <li>Over 800 verified boards, every one with exactly one solution</li>
          <li>Steady, Tricky and Fiendish levels</li>
          <li>Its own stats, best times and fewest moves</li>
          <li>Daily and Hard stay free, forever</li>
        </ul>

        <div className="plans" role="radiogroup" aria-label="Choose a plan">
          {(['monthly', 'lifetime'] as Plan[]).map((p) => (
            <button
              key={p}
              role="radio"
              aria-checked={plan === p}
              className={`plan${plan === p ? ' is-on' : ''}`}
              onClick={() => setPlan(p)}
            >
              {p === 'lifetime' && <span className="plan-flag">Best value</span>}
              <span className="plan-name">{PRICES[p].label}</span>
              <span className="plan-price">{PRICES[p].price}</span>
              <span className="plan-period">{PRICES[p].period}</span>
            </button>
          ))}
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
            Dev only: simulate a {PRICES[plan].label.toLowerCase()} purchase
          </button>
        )}

        <p className="paywall-fine">
          Payments are processed securely by Stripe. The monthly plan renews automatically and you can cancel any time.
        </p>
      </div>
    </Modal>
  );
}
