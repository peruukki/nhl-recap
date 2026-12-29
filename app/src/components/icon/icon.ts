import { div } from '@cycle/dom';
import html from 'snabby';

import cold1 from './cold-1.svg?raw';
import cold2 from './cold-2.svg?raw';
import cold3 from './cold-3.svg?raw';
import externalLink from './external-link.svg?raw';
import hot1 from './hot-1.svg?raw';
import hot2 from './hot-2.svg?raw';
import hot3 from './hot-3.svg?raw';
import pause from './pause.svg?raw';
import play from './play.svg?raw';
import playoffSpotClose from './playoff-spot-close.svg?raw';
import playoffSpotFar from './playoff-spot-far.svg?raw';
import playoffSpotIn from './playoff-spot-in.svg?raw';
import playoffSpotSafe from './playoff-spot-safe.svg?raw';
import skip from './skip.svg?raw';
import skipToEnd from './skip-to-end.svg?raw';

const icons = {
  cold1,
  cold2,
  cold3,
  externalLink,
  hot1,
  hot2,
  hot3,
  pause,
  play,
  playoffSpotClose,
  playoffSpotFar,
  playoffSpotIn,
  playoffSpotSafe,
  skip,
  skipToEnd,
};

/**
 * Renders an icon.
 *
 * @param name Supported icon name
 * @param options Set `isDecorative: true` if the icon should be hidden from assistive technology
 */
export function Icon(name: keyof typeof icons, options?: { isDecorative: boolean }) {
  return div(
    `.icon.icon--${name}`,
    options?.isDecorative ? { attrs: { 'aria-hidden': 'true' } } : {},
    [html([icons[name]])],
  );
}
