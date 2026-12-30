import { button, div, span } from '@cycle/dom';

import type { GameEvent } from '../types';
import type { InitialAnimation } from './app';
import Icon from './icon';

type Props = {
  event: GameEvent | null;
  haveGamesStarted: boolean;
  initialAnimation: InitialAnimation;
  isPlaying: boolean;
};

export default function PlaybackControls({
  event,
  haveGamesStarted,
  initialAnimation,
  isPlaying,
}: Props) {
  const isFinished = event?.type === 'end';
  const isAtEnd = !!event && ['pre-summary', 'summary', 'end'].includes(event.type);
  const showBackToStart = !!event && event.type !== 'start';
  const isControlsHidden = !haveGamesStarted || initialAnimation === 'initial';
  const isButtonsHidden = !haveGamesStarted || initialAnimation !== 'enter-floating-content';
  const isPlayButtonHidden = isButtonsHidden || isFinished;
  const isSkipToEndButtonHidden = isButtonsHidden || isAtEnd;
  const buttonText = isPlaying ? 'Pause' : 'Play';
  const buttonType = isPlaying ? 'pause' : 'play';
  const showIcon = haveGamesStarted;

  const dynamicClassNames = {
    [`button--${buttonType}`]: showIcon,
    'button--hidden': isPlayButtonHidden,
  };

  return div('.playback-controls', { class: { 'playback-controls--hidden': isControlsHidden } }, [
    button(
      '.button.button--back-to-start',
      {
        class: {
          'button--hidden': !showBackToStart,
        },
      },
      [
        span('.visible-button', [
          haveGamesStarted ? Icon('skipToEnd', { isDecorative: true }) : null,
          span('.visually-hidden', 'Back to start'),
        ]),
        span('.button-label', { attrs: { 'aria-hidden': 'true' } }, 'Start'),
      ],
    ),
    button(
      '.button.button--previous-period',
      {
        class: {
          'button--hidden': !showBackToStart,
        },
      },
      [
        span('.visible-button', [
          haveGamesStarted ? Icon('skip', { isDecorative: true }) : null,
          span('.visually-hidden', 'Previous period'),
        ]),
        span('.button-label', { attrs: { 'aria-hidden': 'true' } }, 'Previous'),
      ],
    ),
    button(
      '.button.play-pause-button',
      { class: dynamicClassNames, props: { ariaLive: 'polite' } },
      [
        span('.visible-button', [
          ...(showIcon
            ? [Icon('play', { isDecorative: true }), Icon('pause', { isDecorative: true })]
            : []),
        ]),
        span('.button-label', buttonText),
      ],
    ),
    button(
      '.button.button--next-period',
      {
        class: {
          'button--hidden': isSkipToEndButtonHidden,
        },
      },
      [
        span('.visible-button', [
          haveGamesStarted ? Icon('skip', { isDecorative: true }) : null,
          span('.visually-hidden', 'Next period'),
        ]),
        span('.button-label', { attrs: { 'aria-hidden': 'true' } }, 'Next'),
      ],
    ),
    button(
      '.button.button--skip-to-end',
      {
        class: {
          'button--hidden': isSkipToEndButtonHidden,
        },
      },
      [
        span('.visible-button', [
          haveGamesStarted ? Icon('skipToEnd', { isDecorative: true }) : null,
          span('.visually-hidden', 'Skip to end'),
        ]),
        span('.button-label', { attrs: { 'aria-hidden': 'true' } }, 'End'),
      ],
    ),
  ]);
}
