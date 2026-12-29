import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DetailedHTMLProps, type HTMLAttributes } from 'react';
import type { LogicStep } from '../engine/logic';
import type { Puzzle } from '../engine/types';
import { coachInstructions, coachSuggestions, coachTools, TOOL_LABELS, type ToolSource } from '../game/coach';
import type { GameState } from '../game/rules';
import { Modal } from './Modal';

/**
 * The coach's chat, drawn by AI Connect (https://github.com/tensorpass/aiconnect).
 * Answers run on the player's own AI account or TensorPass's free answers, so the
 * site pays nothing. Nothing is loaded or sent until a player opens it.
 * See docs/COACH.md.
 */

const SITE_KEY = import.meta.env.VITE_TENSORPASS_SITE_KEY || undefined;

/** Off on the live site until it has a key. Always on in local development. */
export const COACH_ON = import.meta.env.DEV || !!SITE_KEY;

type ChatElement = HTMLElement & { tools?: ToolSource };
type ChatProps = DetailedHTMLProps<HTMLAttributes<ChatElement>, ChatElement> & Record<string, unknown>;

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'aiconnect-chat': ChatProps;
    }
  }
}

interface Props {
  puzzle: Puzzle;
  game: GameState;
  steps: LogicStep[];
  onClose: () => void;
}

export function Coach({ puzzle, game, steps, onClose }: Props) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    let live = true;
    import('@tensorpass/aiconnect-elements/aiconnect-elements.js').then(
      () => live && setState('ready'),
      () => live && setState('failed'),
    );
    return () => {
      live = false;
    };
  }, []);

  const chat = useRef<ChatElement>(null);
  const tools = useMemo(() => coachTools({ puzzle, game, steps }), [puzzle, game, steps]);
  useLayoutEffect(() => {
    if (chat.current) chat.current.tools = tools;
  }, [tools, state]);

  return (
    <Modal title="Ask the coach" onClose={onClose}>
      <div className="coach">
        {state === 'ready' ? (
          <aiconnect-chat
            ref={chat}
            site-key={SITE_KEY}
            system={coachInstructions(puzzle.id)}
            heading="Coach"
            intro="Ask how this board works, or why a block couldn’t go where you tried it."
            placeholder="Ask about this board"
            suggestions={JSON.stringify(coachSuggestions(puzzle, game))}
            tool-labels={JSON.stringify(TOOL_LABELS)}
            credit=""
          >
            <p slot="footer" className="coach-note">
              Your questions and this board go to the AI service that answers.{' '}
              <a href="/privacy.html#coach" target="_blank" rel="noreferrer">
                Privacy
              </a>
            </p>
          </aiconnect-chat>
        ) : (
          <p className="coach-wait" role="status">
            {state === 'loading' ? 'Fetching the coach…' : 'The coach couldn’t load. Check your connection, then reload the page.'}
          </p>
        )}
      </div>
    </Modal>
  );
}
