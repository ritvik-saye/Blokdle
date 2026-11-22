import { useState } from 'react';
import { deviceId } from '../game/community';
import { consentNeeded, getConsent, setConsent, type Consent } from '../game/consent';
import { Modal } from './Modal';

/** First-visit question, shown only when Google ads are switched on for the site. */
export function ConsentBanner({ onDone }: { onDone: () => void }) {
  const choose = (c: Consent) => {
    setConsent(c);
    onDone();
  };
  return (
    <div className="consent" role="dialog" aria-label="Cookies for ads">
      <p>
        Hints are paid for with short ads. May Google use cookies to show them? If not, you’ll see Blokdle’s own ad
        instead. <a href="/privacy.html#ads">Privacy policy</a>
      </p>
      <div className="consent-actions">
        <button className="btn" onClick={() => choose('denied')}>
          No thanks
        </button>
        <button className="btn btn-primary" onClick={() => choose('granted')}>
          Allow
        </button>
      </div>
    </div>
  );
}

export const shouldAskConsent = () => consentNeeded() && getConsent() === null;

/** "Cookie choices": what Blokdle keeps, the ad choice, and the player id for deletion requests. */
export function CookieChoices({ onClose }: { onClose: () => void }) {
  const [choice, setChoice] = useState(getConsent());
  const needed = consentNeeded();
  const change = (c: Consent) => {
    const was = getConsent();
    setConsent(c);
    setChoice(c);
    // Google's script can't be unloaded once it's running, so start fresh.
    if (was === 'granted' && c === 'denied') window.location.reload();
  };
  return (
    <Modal title="Cookie choices" onClose={onClose}>
      <div className="cookie-choices">
        <p>
          Blokdle sets no cookies of its own. Your games, stats and settings are kept in this browser’s storage so the game
          works between visits.
        </p>
        {needed ? (
          <>
            <h3>Google ads for hints</h3>
            <div className="choice-row" role="radiogroup" aria-label="Google ad cookies">
              <button role="radio" aria-checked={choice === 'granted'} className={choice === 'granted' ? 'is-on' : ''} onClick={() => change('granted')}>
                Allow
              </button>
              <button role="radio" aria-checked={choice === 'denied'} className={choice === 'denied' ? 'is-on' : ''} onClick={() => change('denied')}>
                Don’t allow
              </button>
            </div>
            <p className="muted">
              {choice === 'granted'
                ? 'Google may use cookies to show and personalise the ads you watch for hints.'
                : 'Google ads are never loaded. Hints show Blokdle’s own short ad instead.'}
            </p>
          </>
        ) : (
          <p className="muted">Google ads aren’t switched on, so nothing on this site uses ad cookies right now.</p>
        )}
        <h3>Your player id</h3>
        <p className="muted">
          Finished boards are compared using this random id, not your name. Quote it if you want us to delete your
          results.
        </p>
        <code className="player-id">{deviceId()}</code>
        <p className="legal-links">
          <a href="/privacy.html">Privacy policy</a> · <a href="/terms.html">Terms of use</a>
        </p>
      </div>
    </Modal>
  );
}
