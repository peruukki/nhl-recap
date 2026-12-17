import xs, { type Stream } from 'xstream';

import type { GameDisplay, GameEvent, GameEventClockTime, Scores } from '../types';
import {
  hasClockPassedCurrentProgress,
  hasGameFinished,
  hasGameStarted,
  isGameInProgress,
} from './utils';

export default function getGameDisplays$(
  events$: Stream<GameEvent> | Stream<GameEvent | null>,
  scores$: Stream<Scores>,
): Stream<GameDisplay[]> {
  const initialgameDisplays$ = scores$
    .filter((scores) => scores.games.length > 0)
    .map((scores) =>
      Array.from<ArrayLike<never>, GameDisplay>({ length: scores.games.length }, () => 'pre-game'),
    );
  const normalizedEvents$: Stream<GameEvent | null> = events$.map((event) => event);
  const gameDisplays$: Stream<GameDisplay[]> = xs
    .combine(scores$, normalizedEvents$)
    .map(([scores, event]) => {
      if (!event) {
        return Array.from<ArrayLike<never>, GameDisplay>(
          { length: scores.games.length },
          () => 'pre-game',
        );
      }
      const isPlaybackFinished = ['end', 'pre-summary', 'summary'].includes(event.type);
      return scores.games.map((game) => {
        if (!hasGameStarted(game.status.state)) {
          return 'pre-game';
        }
        if (
          !isPlaybackFinished &&
          isGameInProgress(game.status.state) &&
          hasClockPassedCurrentProgress(event as GameEventClockTime, game.status)
        ) {
          return 'in-progress';
        }
        if (event.type === 'pre-summary') {
          return hasGameFinished(game.status.state)
            ? 'pre-summary-finished'
            : 'pre-summary-in-progress';
        }
        if (event.type === 'summary') {
          return hasGameFinished(game.status.state) ? 'summary-finished' : 'summary-in-progress';
        }
        if (event.type === 'end') {
          return hasGameFinished(game.status.state)
            ? 'post-game-finished'
            : 'post-game-in-progress';
        }
        return 'playback';
      });
    });
  const gameDisplaysWithInitialValues$ = xs.merge(initialgameDisplays$, gameDisplays$);
  return gameDisplaysWithInitialValues$;
}
