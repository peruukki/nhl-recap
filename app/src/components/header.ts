import { button, div, h1, header, span, type VNode } from '@cycle/dom';

import type { GameEvent, Scores } from '../types';
import Icon from './icon';

type Props = {
  clockVtree: VNode;
  date: Scores['date'];
  event: GameEvent | null;
  haveGamesStarted: boolean;
  isPlaying: boolean;
};

export default function Header({ clockVtree, date, event, haveGamesStarted, isPlaying }: Props) {
  const hasPlaybackStarted = !!event;
  const isFinished = event?.type === 'end';
  const isAtEnd = !!event && ['pre-summary', 'summary', 'end'].includes(event.type);
  const buttonText = isPlaying ? 'Pause' : 'Play';
  const buttonType = isPlaying ? 'pause' : 'play';
  const showIcon = haveGamesStarted;

  const dynamicClassNames = {
    [`button--${buttonType}`]: showIcon,
    'expand--last': haveGamesStarted && !hasPlaybackStarted,
    'button--hidden': isFinished,
  };

  return header(
    '.header',
    div('.header__container', [
      h1('.header__title', [span('.all-caps', 'NHL'), ' Recap']),
      button(
        '.button.play-pause-button',
        { props: { ariaLive: 'polite' }, class: dynamicClassNames },
        [
          span('.visible-button', [
            showIcon ? Icon(buttonType, { isDecorative: true }) : null,
            span('.visually-hidden', buttonText),
          ]),
        ],
      ),
      div('.header__right', [
        button(
          '.button.button--skip-to-end',
          {
            class: {
              'expand--after-last': haveGamesStarted && !hasPlaybackStarted,
              'button--hidden': !haveGamesStarted || isAtEnd,
            },
          },
          [
            span('.visible-button', [
              haveGamesStarted ? Icon('skip', { isDecorative: true }) : null,
              span('.visually-hidden', 'Skip to end'),
            ]),
          ],
        ),
        !hasPlaybackStarted && date ? span('.header__date.fade-in', date.pretty) : clockVtree,
      ]),
    ]),
  );
}
