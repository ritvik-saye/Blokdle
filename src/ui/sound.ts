import { store } from '../game/storage';

/** Tiny synthesized sound effects. No audio files, nothing to load. */
let ctx: AudioContext | null = null;
let enabled = store.get<boolean>('sound') ?? true;

export const soundEnabled = () => enabled;
export function setSoundEnabled(v: boolean) {
  enabled = v;
  store.set('sound', v);
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; delay?: number; slide?: number } = {}) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + (opts.delay ?? 0);
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.slide) o.frequency.exponentialRampToValueAtTime(freq * opts.slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.18, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const buzz = (ms: number | number[]) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* unsupported */
  }
};

export const sfx = {
  pick() {
    tone(660, 0.05, { type: 'triangle', gain: 0.06 });
  },
  place() {
    tone(220, 0.09, { type: 'triangle', gain: 0.22, slide: 0.7 });
    tone(880, 0.03, { gain: 0.05 });
    buzz(8);
  },
  rotate() {
    tone(520, 0.04, { type: 'triangle', gain: 0.05 });
  },
  nope() {
    tone(150, 0.12, { type: 'square', gain: 0.04, slide: 0.8 });
    buzz([6, 30, 6]);
  },
  spare() {
    tone(392, 0.08, { type: 'triangle', gain: 0.1, slide: 0.6 });
    tone(262, 0.12, { type: 'triangle', gain: 0.08, delay: 0.06, slide: 0.7 });
    buzz(14);
  },
  hint() {
    tone(784, 0.1, { gain: 0.08 });
    tone(1046, 0.14, { gain: 0.06, delay: 0.07 });
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.12, delay: i * 0.08 }));
    buzz([10, 40, 10, 40, 20]);
  },
  lose() {
    [330, 262, 196].forEach((f, i) => tone(f, 0.26, { type: 'triangle', gain: 0.1, delay: i * 0.12 }));
  },
};
