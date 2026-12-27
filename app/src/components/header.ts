import { div, h1, header, span, type VNode } from '@cycle/dom';

import type { GameEvent, Scores } from '../types';
import type { InitialAnimation } from './app';
import PlaybackControls from './playback-controls';

type Props = {
  clockVtree: VNode;
  date: Scores['date'];
  event: GameEvent | null;
  haveGamesStarted: boolean;
  initialAnimation: InitialAnimation;
  isPlaying: boolean;
};

export default function Header({
  clockVtree,
  date,
  event,
  haveGamesStarted,
  initialAnimation,
  isPlaying,
}: Props) {
  const hasPlaybackStarted = !!event;

  return header(
    '.header',
    div('.header__container', [
      div('.header__left', [h1('.header__title', [span('.all-caps', 'NHL'), ' Recap'])]),
      PlaybackControls({ event, haveGamesStarted, initialAnimation, isPlaying }),
      div('.header__right', [
        !hasPlaybackStarted && date ? span('.header__date.fade-in', date.pretty) : clockVtree,
      ]),
    ]),
  );
}
