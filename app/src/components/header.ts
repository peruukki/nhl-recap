import { div, h1, header, span, type VNode } from '@cycle/dom';

import type { GameEvent, Scores } from '../types';

type Props = {
  clockVtree: VNode;
  date: Scores['date'];
  event: GameEvent | null;
};

export default function Header({ clockVtree, date, event }: Props) {
  const hasPlaybackStarted = !!event;

  return header(
    '.header',
    div('.header__container', [
      div('.header__left', [h1('.header__title', [span('.all-caps', 'NHL'), ' Recap'])]),
      div('.header__right', [
        !hasPlaybackStarted && date ? span('.header__date.fade-in', date.pretty) : clockVtree,
      ]),
    ]),
  );
}
