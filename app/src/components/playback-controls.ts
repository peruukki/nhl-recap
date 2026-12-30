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
  const isBackToStartDisabled = !showBackToStart;
  const isPlayButtonDisabled = isFinished;
  const isSkipToEndDisabled = isAtEnd;
  const buttonText = isPlaying ? 'Pause' : 'Play';
  const buttonType = isPlaying ? 'pause' : 'play';
  const showIcon = haveGamesStarted;

  const dynamicClassNames = {
    [`button--${buttonType}`]: showIcon,
    'button--hidden': isButtonsHidden,
  };

  const getDisabledAttrs = (isDisabled: boolean) => ({
    attrs: isDisabled ? { 'aria-disabled': 'true' } : {},
  });

  return div('.playback-controls', { class: { 'playback-controls--hidden': isControlsHidden } }, [
    button(
      '.button.button--back-to-start',
      {
        ...getDisabledAttrs(isBackToStartDisabled),
        class: {
          'button--hidden': isButtonsHidden,
        },
      },
      [
        span('.visible-button', [
          haveGamesStarted ? Icon('skipToEnd', { isDecorative: true }) : null,
        ]),
        span('.button-label', 'Start'),
      ],
    ),
    button(
      '.button.button--previous-period',
      {
        ...getDisabledAttrs(isBackToStartDisabled),
        class: {
          'button--hidden': isButtonsHidden,
        },
      },
      [
        span('.visible-button', [haveGamesStarted ? Icon('skip', { isDecorative: true }) : null]),
        span('.button-label', 'Previous period'),
      ],
    ),
    button(
      '.button.play-pause-button',
      {
        ...getDisabledAttrs(isPlayButtonDisabled),
        class: dynamicClassNames,
        props: { ariaLive: 'polite' },
      },
      [
        span('.visible-button', [
          ...(showIcon
            ? [Icon('play', { isDecorative: true }), Icon('pause', { isDecorative: true })]
            : []),
        ]),
        span('.button-label.fade-in-fast', { key: buttonText }, buttonText),
      ],
    ),
    button(
      '.button.button--next-period',
      {
        ...getDisabledAttrs(isSkipToEndDisabled),
        class: {
          'button--hidden': isButtonsHidden,
        },
      },
      [
        span('.visible-button', [haveGamesStarted ? Icon('skip', { isDecorative: true }) : null]),
        span('.button-label', 'Next period'),
      ],
    ),
    button(
      '.button.button--skip-to-end',
      {
        ...getDisabledAttrs(isSkipToEndDisabled),
        class: {
          'button--hidden': isButtonsHidden,
        },
      },
      [
        span('.visible-button', [
          haveGamesStarted ? Icon('skipToEnd', { isDecorative: true }) : null,
        ]),
        span('.button-label', 'End'),
      ],
    ),
  ]);
}
