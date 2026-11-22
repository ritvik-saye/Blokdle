import { useCallback, useEffect, useState } from 'react';
import type { Tier } from './engine/types';
import type { Mode } from './game/rules';
import { canPlayTier, handleCheckoutReturn, hasUnlimited, type Plan } from './game/billing';
import { flushPending } from './game/community';
import { store } from './game/storage';
import { Game } from './ui/Game';
import { HelpModal } from './ui/HelpModal';
import { Home } from './ui/Home';
import { Paywall } from './ui/Paywall';
import { StatsModal } from './ui/StatsModal';
import { ConsentBanner, CookieChoices, shouldAskConsent } from './ui/Consent';

type Screen = { kind: 'home' } | { kind: 'play'; mode: Mode; tier: Tier; n: number };

const MODE_HASH: Record<string, Mode> = { '#daily': 'daily', '#hard': 'hard', '#unlimited': 'unlimited' };

export default function App() {
  const [tier, setTier] = useState<Tier>(() => store.get<Tier>('unlimited-tier') ?? 'steady');
  const [screen, setScreen] = useState<Screen>(() => {
    const m = MODE_HASH[window.location.hash];
    if (m === 'unlimited' && !canPlayTier(tier)) return { kind: 'home' };
    return m ? { kind: 'play', mode: m, tier, n: 0 } : { kind: 'home' };
  });
  const [askConsent, setAskConsent] = useState(shouldAskConsent);
  const [modal, setModal] = useState<'help' | 'stats' | 'paywall' | 'cookies' | null>(() =>
    window.location.hash === '#unlimited' && !canPlayTier(tier) ? 'paywall' : store.get<boolean>('seen-help') ? null : 'help',
  );
  // Which plan the paywall suggests, and the Unlimited level to open once bought.
  const [want, setWant] = useState<{ plan: Plan; tier: Tier }>(() => ({ plan: hasUnlimited() ? 'hard' : 'standard', tier }));
  const [unlocked, setUnlocked] = useState(hasUnlimited);
  const [thanks, setThanks] = useState(false);

  // Send any results that couldn't be sent earlier (e.g. while offline).
  useEffect(() => {
    void flushPending();
  }, []);

  // Coming back from Stripe checkout.
  useEffect(() => {
    handleCheckoutReturn().then((plan) => {
      setUnlocked(hasUnlimited());
      if (plan) {
        setThanks(true);
        setModal(null);
        const t = store.get<Tier>('unlimited-tier') ?? 'steady';
        setScreen({ kind: 'play', mode: 'unlimited', tier: canPlayTier(t) ? t : 'tricky', n: 0 });
      }
    });
  }, []);

  const play = useCallback(
    (mode: Mode, t?: Tier) => {
      const nt = t ?? tier;
      // Unlimited is the paid mode; its Hard level needs the bigger plan.
      if (mode === 'unlimited' && !canPlayTier(nt)) {
        // Without the Hard plan, a remembered Hard level falls back to Tricky.
        const fallback = hasUnlimited() && !t ? 'tricky' : null;
        if (fallback) {
          setTier(fallback);
          store.set('unlimited-tier', fallback);
          setModal(null);
          setScreen((s) => ({ kind: 'play', mode, tier: fallback, n: s.kind === 'play' ? s.n + 1 : 0 }));
          window.history.replaceState(null, '', '#unlimited');
          return;
        }
        setWant({ plan: hasUnlimited() || nt === 'fiendish' ? 'hard' : 'standard', tier: nt });
        setModal('paywall');
        return;
      }
      if (mode === 'unlimited' && t && t !== tier) {
        setTier(t);
        store.set('unlimited-tier', t);
      }
      setModal(null);
      setScreen((s) => ({ kind: 'play', mode, tier: nt, n: s.kind === 'play' ? s.n + 1 : 0 }));
      if (mode !== 'practice') window.history.replaceState(null, '', `#${mode}`);
      window.scrollTo(0, 0);
    },
    [tier],
  );
  const home = useCallback(() => {
    setScreen({ kind: 'home' });
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const closeHelp = useCallback(() => {
    store.set('seen-help', true);
    setModal(null);
  }, []);
  const closeStats = useCallback(() => setModal(null), []);

  // Hard gets its own after-dark look so you always know you're in the hard one.
  const hardTheme = screen.kind === 'play' && screen.mode === 'hard';
  useEffect(() => {
    document.documentElement.dataset.theme = hardTheme ? 'hard' : 'paper';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hardTheme ? '#1b1916' : '#f4efe6');
  }, [hardTheme]);

  return (
    <>
      {screen.kind === 'home' ? (
        <Home
          onPlay={play}
          onHelp={() => setModal('help')}
          onStats={() => setModal('stats')}
          onCookies={() => setModal('cookies')}
          unlimitedTier={tier}
          unlimitedLocked={!unlocked}
        />
      ) : (
        <Game
          key={`${screen.mode}-${screen.tier}-${screen.n}`}
          mode={screen.mode}
          tier={screen.mode === 'unlimited' ? screen.tier : tier}
          onExit={home}
          onHelp={() => setModal('help')}
          onStats={() => setModal('stats')}
          onPlay={play}
        />
      )}
      {modal === 'help' && (
        <HelpModal
          onClose={closeHelp}
          onPractice={() => {
            store.set('seen-help', true);
            play('practice');
          }}
        />
      )}
      {modal === 'paywall' && (
        <Paywall
          suggest={want.plan}
          onClose={() => setModal(null)}
          onUnlocked={() => {
            setUnlocked(true);
            setModal(null);
            setThanks(true);
            const t = canPlayTier(want.tier) ? want.tier : 'tricky';
            setTier(t);
            store.set('unlimited-tier', t);
            setScreen((s) => ({ kind: 'play', mode: 'unlimited', tier: t, n: s.kind === 'play' ? s.n + 1 : 0 }));
            window.history.replaceState(null, '', '#unlimited');
          }}
        />
      )}
      {thanks && (
        <div className="thanks-toast" role="status" onAnimationEnd={() => setThanks(false)}>
          {hasUnlimited() && canPlayTier('fiendish') ? 'Unlimited + Hard unlocked' : 'Unlimited unlocked'}. Thank you for supporting Blokdle!
        </div>
      )}
      {modal === 'cookies' && <CookieChoices onClose={() => setModal(null)} />}
      {askConsent && modal === null && <ConsentBanner onDone={() => setAskConsent(false)} />}
      {modal === 'stats' && (
        <StatsModal
          onClose={closeStats}
          initial={screen.kind === 'play' && screen.mode !== 'practice' ? screen.mode : 'daily'}
        />
      )}
    </>
  );
}
