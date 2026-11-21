/// <reference lib="webworker" />
import type { PackedPuzzle } from './codec';
import { solveLogically, type LogicStep } from './logic';

/** Off-main-thread logic analysis: hint order and the "How it fits" walkthrough. */
export type WorkerRequest = { id: number; type: 'analyze'; puzzle: PackedPuzzle };

export type WorkerResponse =
  | { id: number; type: 'analysis'; steps: LogicStep[] }
  | { id: number; type: 'error'; message: string };

const post = (m: WorkerResponse) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  try {
    const x = msg.puzzle;
    const pieces = x.s.map(([, , w, h]) => ({ a: Math.max(w, h), b: Math.min(w, h) }));
    const res = solveLogically(x.w, x.h, x.k, pieces);
    post({ id: msg.id, type: 'analysis', steps: res.steps });
  } catch (err) {
    post({ id: msg.id, type: 'error', message: String(err) });
  }
};
