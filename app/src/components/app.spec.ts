import { div, type MainDOMSource, mockDOMSource, span, type VNode } from '@cycle/dom';
import { makeHTTPDriver, type RequestInput } from '@cycle/http';
import nock from 'nock';
import { describe, expect, it, vi } from 'vitest';
import xs, { type Stream } from 'xstream';

import { scoresAllRegularTime as apiResponse } from '../test/data';
import { assertStreamValues } from '../test/test-utils';
import app from './app';

vi.mock(import('../utils/animations'), () => ({
  getAnimationDuration: (durationMs: number) => durationMs,
  highlightGame: vi.fn(),
  highlightGoal: vi.fn(),
  highlightPlayPauseButtonChange: vi.fn(),
  stopGameHighlight: vi.fn(),
}));

const dropCounts = {
  finalStatusMessage: 1,
  scores: 2,
  transitioningStatusMessage: 1,
};

describe('app', () => {
  const nhlScoreApiHost = 'https://nhl-score-api.herokuapp.com';
  const nhlScoreApiPath = '/api/scores/latest';
  const nhlScoreApiUrl = nhlScoreApiHost + nhlScoreApiPath;

  it('should initially show a message about fetching latest scores', async () => {
    const sinks = run(xs.empty());
    await assertStreamValues(sinks.DOM.take(1), (vtree) => {
      expect(getStatusNode(vtree)).toEqual(
        expectedStatusVtree(['Fetching latest scores', span('.loader')], '.fade-in'),
      );
    });
  });

  it('should fade out the message about fetching latest scores', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(
      sinks.DOM.drop(dropCounts.transitioningStatusMessage).take(1),
      (vtree) => {
        expect(getStatusNode(vtree)).toEqual(
          expectedStatusVtree(['Fetching latest scores', span('.loader')], '.fade-out'),
        );
      },
    );
  });

  it('should fetch latest scores by default', async () => {
    const sinks = run(xs.empty());
    await assertStreamValues(sinks.HTTP, (request) => {
      expect(request.url).toEqual(`${nhlScoreApiUrl}?include=rosters`);
    });
  });

  it('should fetch scores for specific date when date parameter is set', async () => {
    const sinks = run(xs.empty(), { search: '?date=2024-01-15' });
    await assertStreamValues(sinks.HTTP, (request) => {
      expect(request.url).toEqual(
        `${nhlScoreApiHost}/api/scores?include=rosters&startDate=2024-01-15`,
      );
    });
  });

  it('should render fethed latest scores', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(sinks.DOM.drop(dropCounts.scores).take(1), (vtree) => {
      const scoreListNode = getScoreListNode(vtree);
      expect(scoreListNode?.sel).toEqual('div.score-list');

      const gameScoreNodes = scoreListNode?.children;
      expect(gameScoreNodes?.map((node) => (typeof node !== 'string' ? node.sel : node))).toEqual([
        'div.game-container',
        'div.game-container',
      ]);
    });
  });

  it('should set single game classname', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, { ...apiResponse, games: apiResponse.games.slice(0, 1) });

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(sinks.DOM.drop(dropCounts.scores).take(1), (vtree) => {
      const scoreListNode = getScoreListNode(vtree);
      expect(scoreListNode?.sel).toEqual('div.score-list.score-list--single-game');
    });
  });

  it('should show a delayed and animated play button', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(sinks.DOM.drop(dropCounts.scores).take(1), (vtree) => {
      const playButtonNode = getPlayButtonNode(vtree);
      expect(playButtonNode?.sel).toEqual('button.button.play-pause-button');
      expect(playButtonNode?.data?.class?.['button--hidden']).toBe(true);
    });
  });

  it('should reveal the play and skip-to-end buttons after the initial animation delay', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const sinks = run(xs.of(nhlScoreApiUrl), {
      initialAnimationDelayMs: 10,
    });
    const emissions: VNode[] = [];
    await assertStreamValues(sinks.DOM.drop(dropCounts.scores).take(3), (vtree) => {
      emissions.push(vtree);
    });

    const [initial, enterControls, enter] = emissions;
    expect(getPlaybackControlsNode(initial)?.data?.class?.['playback-controls--hidden']).toBe(true);
    expect(getPlayButtonNode(initial)?.data?.class?.['button--hidden']).toBe(true);
    expect(getNextPeriodButtonNode(initial)?.data?.class?.['button--hidden']).toBe(true);
    expect(getEndButtonNode(initial)?.data?.class?.['button--hidden']).toBe(true);

    expect(getPlaybackControlsNode(enterControls)?.data?.class?.['playback-controls--hidden']).toBe(
      false,
    );
    expect(getPlayButtonNode(enterControls)?.data?.class?.['button--hidden']).toBe(true);
    expect(getNextPeriodButtonNode(enterControls)?.data?.class?.['button--hidden']).toBe(true);
    expect(getEndButtonNode(enterControls)?.data?.class?.['button--hidden']).toBe(true);

    expect(getPlaybackControlsNode(enter)?.data?.class?.['playback-controls--hidden']).toBe(false);
    expect(getPlayButtonNode(enter)?.data?.class?.['button--hidden']).toBe(false);
    expect(getNextPeriodButtonNode(enter)?.data?.class?.['button--hidden']).toBe(false);
    expect(getEndButtonNode(enter)?.data?.class?.['button--hidden']).toBe(false);
  });

  it('should show an end button to the right of the play/pause button', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(sinks.DOM.drop(dropCounts.scores).take(1), (vtree) => {
      const endButtonNode = getEndButtonNode(vtree);
      expect(endButtonNode?.sel).toEqual('button.button.button--skip-to-end');
      const visibleButton = endButtonNode?.children?.[0] as VNode | undefined;
      expect(visibleButton?.sel).toEqual('span.visible-button');
      expect((visibleButton?.children?.[0] as VNode | undefined)?.sel).toEqual(
        'div.icon.icon--skipToEnd',
      );
    });
  });

  it('should disable the back-to-start and previous buttons initially and enable them after skipping to the end', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const endClick$ = xs.create<Event>();
    const backToStartClick$ = xs.create<Event>();
    const sinks = run(xs.of(nhlScoreApiUrl), { backToStartClick$, endClick$ });
    let step = 0;

    await assertStreamValues(
      sinks.DOM.drop(dropCounts.scores)
        .filter((vtree) => {
          if (step === 0) {
            expect(getBackToStartButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBe('true');
            expect(getPreviousPeriodButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBe('true');
            step = 1;
            setTimeout(() => endClick$.shamefullySendNext({} as Event), 0);
            return false;
          }
          if (step === 1 && getClockNode(vtree)?.sel === 'span.clock') {
            expect(getBackToStartButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBeUndefined();
            expect(
              getPreviousPeriodButtonNode(vtree)?.data?.attrs?.['aria-disabled'],
            ).toBeUndefined();
            step = 2;
            setTimeout(() => backToStartClick$.shamefullySendNext({} as Event), 0);
            return false;
          }
          return step === 2 && getDateNode(vtree)?.sel === 'span.header__date.fade-in';
        })
        .take(1),
      (vtree) => {
        expect(getBackToStartButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBe('true');
        expect(getPreviousPeriodButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBe('true');
        expect(getPlayButtonNode(vtree)?.data?.class?.['button--play']).toBe(true);
        expect(getNextPeriodButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBeUndefined();
        expect(getEndButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBeUndefined();
      },
    );
  });

  it('should skip to the end of playback when the end button is clicked', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const endClick$ = xs.create<Event>();
    const sinks = run(xs.of(nhlScoreApiUrl), { endClick$ });
    let hasClicked = false;
    await assertStreamValues(
      sinks.DOM.drop(dropCounts.scores)
        .map((vtree) => {
          if (!hasClicked) {
            hasClicked = true;
            setTimeout(() => endClick$.shamefullySendNext({} as Event), 0);
          }
          return vtree;
        })
        .filter((vtree) => getClockNode(vtree)?.sel === 'span.clock')
        .take(1),
      (vtree) => {
        const playButtonNode = getPlayButtonNode(vtree);
        expect(playButtonNode?.data?.class?.['button--play']).toBe(true);
        const endButtonNode = getEndButtonNode(vtree);
        expect(endButtonNode?.data?.attrs?.['aria-disabled']).toBe('true');
        const nextPeriodButtonNode = getNextPeriodButtonNode(vtree);
        expect(nextPeriodButtonNode?.data?.attrs?.['aria-disabled']).toBe('true');
        const clockNode = getClockNode(vtree);
        expect(clockNode?.sel).toEqual('span.clock');
        const periodNode = clockNode?.children?.[0] as VNode | undefined;
        expect(periodNode?.children?.[0]).toEqual(span('.fade-in-fast', 'Final'));
      },
    );
  });

  it('should skip to the next and previous period-end events when the period buttons are clicked', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const nextPeriodClick$ = xs.create<Event>();
    const previousPeriodClick$ = xs.create<Event>();
    const sinks = run(xs.of(nhlScoreApiUrl), { nextPeriodClick$, previousPeriodClick$ });
    let step = 0;

    await assertStreamValues(
      sinks.DOM.drop(dropCounts.scores)
        .filter((vtree) => {
          if (step === 0) {
            expect(getPreviousPeriodButtonNode(vtree)?.sel).toEqual(
              'button.button.button--previous-period',
            );
            expect(getNextPeriodButtonNode(vtree)?.sel).toEqual(
              'button.button.button--next-period',
            );
            step = 1;
            setTimeout(() => nextPeriodClick$.shamefullySendNext({} as Event), 0);
            return false;
          }
          if (step === 1 && getClockNode(vtree)?.sel === 'span.clock') {
            const periodNode = getClockNode(vtree)?.children?.[0] as VNode | undefined;
            expect(periodNode?.children?.[0]).toEqual(span('.fade-in', { key: 1 }, 'End of 1st'));
            expect(
              getPreviousPeriodButtonNode(vtree)?.data?.attrs?.['aria-disabled'],
            ).toBeUndefined();
            step = 2;
            setTimeout(() => previousPeriodClick$.shamefullySendNext({} as Event), 0);
            return false;
          }
          return step === 2 && getDateNode(vtree)?.sel === 'span.header__date.fade-in';
        })
        .take(1),
      (vtree) => {
        expect(getPreviousPeriodButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBe('true');
        expect(getNextPeriodButtonNode(vtree)?.data?.attrs?.['aria-disabled']).toBeUndefined();
      },
    );
  });

  it('should show the date of the latest scores with a fade-in', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, apiResponse);

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(sinks.DOM.drop(dropCounts.scores).take(1), (vtree) => {
      expect(getDateNode(vtree)).toEqual(expectedDateVtree('Tue Oct 17'));
    });
  });

  it('should show a message if there are no latest scores available', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(200, { date: {}, games: [] });

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(sinks.DOM.drop(dropCounts.finalStatusMessage).take(1), (vtree) => {
      expect(getStatusNode(vtree)).toEqual(
        expectedStatusVtree(['No scores available.'], '.fade-in-fast.nope-animation'),
      );
    });
  });

  it('should show a message if fetching latest scores fails due to network offline', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(404, 'Fake error');

    const sinks = run(xs.of(nhlScoreApiUrl), { isOnline: false });
    await assertStreamValues(sinks.DOM.drop(dropCounts.finalStatusMessage).take(1), (vtree) => {
      expect(getStatusNode(vtree)).toEqual(
        expectedStatusVtree(
          ['Failed to fetch scores: the network is offline.'],
          '.fade-in-fast.nope-animation',
        ),
      );
    });
  });

  it('should show a message if fetching latest scores fails due to non-JSON response content', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(503, '<!DOCTYPE html><html></html>', { 'Content-Type': 'text/html; charset=utf-8' });

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(sinks.DOM.drop(dropCounts.finalStatusMessage).take(1), (vtree) => {
      expect(getStatusNode(vtree)).toEqual(
        expectedStatusVtree(['Failed to fetch scores.'], '.fade-in-fast.nope-animation'),
      );
    });
  });

  it('should show a message if an invalid date parameter is set', async () => {
    const sinks = run(xs.empty(), { search: '?date=oh-no' });
    await assertStreamValues(sinks.DOM.take(1), (vtree) => {
      expect(getStatusNode(vtree)).toEqual(
        expectedStatusVtree(['Invalid date parameter "oh-no".'], '.fade-in-fast.nope-animation'),
      );
    });
  });

  it('should show a message if fetching latest scores fails due to unknown error', async () => {
    nock(nhlScoreApiHost)
      .get(nhlScoreApiPath)
      .times(2) // Dunno why two HTTP requests are sent
      .reply(404, 'Fake error');

    const sinks = run(xs.of(nhlScoreApiUrl));
    await assertStreamValues(sinks.DOM.drop(dropCounts.finalStatusMessage).take(1), (vtree) => {
      expect(getStatusNode(vtree)).toEqual(
        expectedStatusVtree(['Failed to fetch scores.'], '.fade-in-fast.nope-animation'),
      );
    });
  });
});

function run(
  httpRequest$: Stream<string>,
  options: {
    backToStartClick$?: Stream<Event>;
    endClick$?: Stream<Event>;
    initialAnimationDelayMs?: number;
    isOnline?: boolean;
    nextPeriodClick$?: Stream<Event>;
    previousPeriodClick$?: Stream<Event>;
    search?: string;
  } = {
    isOnline: true,
    search: '',
  },
) {
  const driver = makeHTTPDriver();
  const $window = {
    location: { search: options.search ?? '' },
    navigator: { onLine: options.isOnline ?? true },
  } as Window;
  return app($window, {
    fetchStatusExitDurationMs: 0,
    fetchStatusShowDurationMs: 0,
    initialAnimationDelayMs: options.initialAnimationDelayMs ?? 0,
  })({
    DOM: mockDOMSource({
      '.button--back-to-start': { click: options.backToStartClick$ ?? xs.empty() },
      '.button--next-period': { click: options.nextPeriodClick$ ?? xs.empty() },
      '.button--previous-period': { click: options.previousPeriodClick$ ?? xs.empty() },
      '.button--skip-to-end': { click: options.endClick$ ?? xs.empty() },
    }) as unknown as MainDOMSource,
    HTTP: driver(httpRequest$ as Stream<RequestInput | string>),
  });
}

function expectedStatusVtree(status: (string | VNode)[], animationClass: string) {
  const messages = status.filter(
    (item) => typeof item === 'string' || (typeof item === 'object' && item.sel !== 'span.loader'),
  );
  const loader = !animationClass.includes('nope-animation')
    ? span('.loader', [span('', '.'), span('', '.'), span('', '.')])
    : undefined;

  return div(
    `.status${animationClass}`,
    messages.length > 0
      ? messages.map((item, index) => {
          const classModifier = index > 0 ? '.additional-message' : '';
          const isLast = index === messages.length - 1;

          return div(
            `.status__message${classModifier}`,
            isLast && loader ? [item, loader] : [item],
          );
        })
      : loader
        ? [loader]
        : [],
  );
}

function expectedDateVtree(date: string) {
  return span('.header__date.fade-in', date);
}

function getHeaderNode(vtree: VNode) {
  return (vtree.children?.[0] as VNode | undefined)?.children?.[0] as VNode | undefined;
}

function getStatusNode(vtree: VNode) {
  return (vtree.children?.[1] as VNode | undefined)?.children?.[0] as VNode | undefined;
}

function getPlaybackControlsNode(vtree: VNode) {
  return vtree.children?.[2] as VNode | undefined;
}

function getBackToStartButtonNode(vtree: VNode) {
  return getPlaybackControlsNode(vtree)?.children?.[0] as VNode | undefined;
}

function getPreviousPeriodButtonNode(vtree: VNode) {
  return getPlaybackControlsNode(vtree)?.children?.[1] as VNode | undefined;
}

function getPlayButtonNode(vtree: VNode) {
  return getPlaybackControlsNode(vtree)?.children?.[2] as VNode | undefined;
}

function getNextPeriodButtonNode(vtree: VNode) {
  return getPlaybackControlsNode(vtree)?.children?.[3] as VNode | undefined;
}

function getRightHeaderNode(vtree: VNode) {
  return getHeaderNode(vtree)?.children?.[1] as VNode | undefined;
}

function getEndButtonNode(vtree: VNode) {
  return getPlaybackControlsNode(vtree)?.children?.[4] as VNode | undefined;
}

function getDateNode(vtree: VNode) {
  return getRightHeaderNode(vtree)?.children?.[0] as VNode | undefined;
}

function getClockNode(vtree: VNode) {
  return getRightHeaderNode(vtree)?.children?.[0] as VNode | undefined;
}

function getScoreListNode(vtree: VNode) {
  return getStatusNode(vtree);
}
