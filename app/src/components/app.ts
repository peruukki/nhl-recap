import { div, type MainDOMSource, main, span, type VNode } from '@cycle/dom';
import type { HTTPSource, Response } from '@cycle/http';
import classNames from 'classnames';
import xs, { type Stream } from 'xstream';

import getGameDisplays$ from '../events/game-displays';
import gameEvents from '../events/game-events';
import type { GameDisplay, GameEvent, GameEventGameUpdate, Goal, Period, Scores } from '../types';
import * as animations from '../utils/animations';
import { debugFn } from '../utils/debug';
import { delayAtLeast } from '../utils/delay';
import { getGameAnimationIndexes, shouldShowGamesLeft } from '../utils/utils';
import Clock from './clock';
import Game from './game';
import Header from './header';
import PlaybackControls from './playback-controls';

type Sources = {
  DOM: MainDOMSource;
  HTTP: HTTPSource;
};

type Sinks = {
  DOM: Stream<VNode>;
  HTTP: Stream<{ url: string }>;
};

type Actions = {
  backToStart$: Stream<null>;
  date?: string;
  initialAnimation$: Stream<InitialAnimation>;
  isPlaying$: Stream<boolean>;
  nextPeriod$: Stream<null>;
  playbackHasStarted$: Stream<boolean>;
  previousPeriod$: Stream<null>;
  skipToEnd$: Stream<null>;
  status$: Stream<FetchStatus>;
  successApiResponse$: Stream<Scores>;
};

export type InitialAnimation = 'initial' | 'enter-floating-sections' | 'enter-floating-content';

type State = {
  scores: Scores;
  currentGoals: Goal[][];
  initialAnimation: InitialAnimation;
  isPlaying: boolean;
  status: FetchStatus;
  clockVtree: VNode;
  event: GameEvent | null;
  gameDisplays: GameDisplay[];
  haveGamesStarted: boolean;
};

type FetchStatus = {
  messages?: (string | VNode)[];
  state: 'done' | 'fetching' | 'transitioning';
};

type ApiResponseError = { error: { expected: boolean; messages?: (string | VNode)[] } };
type ApiResponseSuccess = { success: Scores };
type ApiResponse = ApiResponseError | ApiResponseSuccess;
function isSuccessApiResponse(response: ApiResponse): response is ApiResponseSuccess {
  return !!(response as ApiResponseSuccess).success;
}

type Options = {
  fetchStatusExitDurationMs: number;
  fetchStatusShowDurationMs: number;
  initialAnimationDelayMs?: number;
};

const defaultInitialAnimationDelayMs = 750;
const controlsEnterLeadMs = 150;

function parseSearchParams($window: Window) {
  const searchParams = new URLSearchParams($window.location.search);
  const dateParam = searchParams.get('date') ?? undefined;
  const isDateParamValid =
    !dateParam ||
    (/^\d{4}-\d{2}-\d{2}$/.test(dateParam) && !Number.isNaN(new Date(dateParam).getTime()));
  return {
    date: dateParam,
    error: !isDateParamValid ? new Error(`Invalid date parameter "${dateParam}".`) : undefined,
  };
}

export default function app($window: Window, options: Options): (sources: Sources) => Sinks {
  return ({ DOM, HTTP }) => {
    const { date, error } = parseSearchParams($window);
    const error$ = error ? xs.of(error) : xs.empty();
    const url = date ? getApiUrl(date) : getApiUrl();
    return {
      DOM: view(model(intent(DOM, HTTP, error$, $window, options, date))),
      HTTP: error ? xs.empty() : xs.of({ url }),
    };
  };
}

function getApiUrl(date?: string): string {
  const host = import.meta.env.VITE_SCORE_API_HOST ?? 'https://nhl-score-api.herokuapp.com';
  return `${host}/api/scores${date ? '' : '/latest'}?include=rosters${date ? `&startDate=${date}` : ''}`;
}

function intent(
  DOM: Sources['DOM'],
  HTTP: Sources['HTTP'],
  error$: Stream<Error>,
  $window: Window,
  options: Options,
  date?: string,
): Actions {
  const apiResponseWithErrors$ = HTTP.select()
    .map((response$) =>
      response$.replaceError((error: unknown) => xs.of({ error }) as unknown as Stream<Response>),
    )
    .flatten()
    .map<ApiResponse>((response) => {
      if (response.error) {
        return { error: { expected: false } };
      }
      try {
        const responseJson = JSON.parse(response.text) as Scores | Scores[];
        const scores = Array.isArray(responseJson) ? responseJson[0] : responseJson;
        return scores.games.length > 0
          ? { success: scores }
          : {
              error: {
                messages: ['No scores available.'],
                expected: true,
              },
            };
      } catch (error) {
        console.error(error);
        return { error: { expected: false } };
      }
    })
    .compose(delayAtLeast(options.fetchStatusShowDurationMs))
    .debug(debugFn('apiResponseWithErrors$'));

  const successApiResponse$ = apiResponseWithErrors$
    .filter((response): response is ApiResponseSuccess => isSuccessApiResponse(response))
    .map((response) => response.success);

  const nonApiError$ = error$.map((error) => ({
    error: { messages: [error.message], expected: true },
  }));

  const apiResponseOrError$ = xs
    .merge(apiResponseWithErrors$, nonApiError$)
    .debug(debugFn('apiResponseOrError$'));

  const isButtonEnabled = (event: Event) => {
    const currentTarget = event.currentTarget;
    return !(
      currentTarget &&
      'getAttribute' in currentTarget &&
      typeof currentTarget.getAttribute === 'function' &&
      currentTarget.getAttribute('aria-disabled') === 'true'
    );
  };

  const playClicks$ = DOM.select('.button--play')
    .events('click')
    .filter(isButtonEnabled)
    .mapTo(true);
  const pauseClicks$ = DOM.select('.button--pause')
    .events('click')
    .filter(isButtonEnabled)
    .mapTo(false);
  const backToStartClicks$ = DOM.select('.button--back-to-start')
    .events('click')
    .filter(isButtonEnabled)
    .mapTo(null);
  const endClicks$ = DOM.select('.button--skip-to-end')
    .events('click')
    .filter(isButtonEnabled)
    .mapTo(null);
  const nextPeriodClicks$ = DOM.select('.button--next-period')
    .events('click')
    .filter(isButtonEnabled)
    .mapTo(null);
  const previousPeriodClicks$ = DOM.select('.button--previous-period')
    .events('click')
    .filter(isButtonEnabled)
    .mapTo(null);
  const isPlaying$ = xs
    .merge(playClicks$, pauseClicks$, backToStartClicks$.mapTo(false))
    .startWith(false);
  const playbackHasStarted$ = xs
    .merge(playClicks$, endClicks$, nextPeriodClicks$)
    .mapTo(true)
    .take(1);

  const getUnexpectedErrorMessage = () => {
    const baseMessage = 'Failed to fetch scores';
    const details = !$window.navigator.onLine ? ': the network is offline' : '';
    return [`${baseMessage}${details}.`];
  };

  const initialStatusMessages = date
    ? [
        `Fetching scores for ${new Date(date).toLocaleDateString('en-US', {
          weekday: 'long',
        })} ${new Date(date).toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
        })}`,
      ]
    : ['Fetching latest scores'];

  const transitioningSuccessStatus$ = xs
    .periodic(animations.getAnimationDuration(options.fetchStatusExitDurationMs))
    .take(1)
    .mapTo<FetchStatus>({ state: 'done' })
    .startWith({ state: 'transitioning', messages: initialStatusMessages });

  const status$ = xs
    .merge(
      successApiResponse$.mapTo(transitioningSuccessStatus$).flatten(),
      apiResponseOrError$
        .filter((response): response is ApiResponseError => !isSuccessApiResponse(response))
        .map<FetchStatus>(({ error }) => ({
          state: 'done',
          messages: error.messages ?? getUnexpectedErrorMessage(),
        })),
    )
    .startWith({ state: 'fetching', messages: initialStatusMessages })
    .debug(debugFn('status$'));

  const initialAnimationDelayMs = options.initialAnimationDelayMs ?? defaultInitialAnimationDelayMs;
  const controlsEnterDelayMs = Math.max(0, initialAnimationDelayMs - controlsEnterLeadMs);
  const scoresReady$ = xs
    .combine(successApiResponse$, status$)
    .filter(([, status]) => status.state === 'done')
    .take(1);
  const initialAnimationTimeline$ = scoresReady$
    .map(() =>
      xs
        .merge(
          xs
            .periodic(animations.getAnimationDuration(controlsEnterDelayMs))
            .take(1)
            .mapTo<InitialAnimation>('enter-floating-sections'),
          xs
            .periodic(animations.getAnimationDuration(initialAnimationDelayMs))
            .take(1)
            .mapTo<InitialAnimation>('enter-floating-content'),
        )
        .endWhen(xs.merge(playbackHasStarted$, xs.never())),
    )
    .flatten();
  const initialAnimation$ = xs
    .merge(
      initialAnimationTimeline$,
      playbackHasStarted$.mapTo<InitialAnimation>('enter-floating-content'),
    )
    .startWith('initial')
    .debug(debugFn('initialAnimation$'));

  return {
    backToStart$: backToStartClicks$,
    initialAnimation$,
    isPlaying$,
    nextPeriod$: nextPeriodClicks$,
    playbackHasStarted$,
    previousPeriod$: previousPeriodClicks$,
    skipToEnd$: endClicks$,
    status$,
    successApiResponse$,
  };
}

function model(actions: Actions): Stream<State> {
  const initialState = { games: [] };
  const scores$ = actions.successApiResponse$.startWith(initialState);

  const clock = Clock({
    backToStart$: actions.backToStart$,
    isPlaying$: actions.isPlaying$,
    nextPeriod$: actions.nextPeriod$,
    previousPeriod$: actions.previousPeriod$,
    props$: xs.of({ interval: 20 }),
    scores$: actions.successApiResponse$.map(({ games }) => games),
    skipToEnd$: actions.skipToEnd$,
  });

  const gameUpdate$ = clock.events$
    .filter((event): event is GameEventGameUpdate => !!event && event.type === 'game-update')
    .map(({ update }) => update);
  gameUpdate$.addListener({
    next: (gameUpdate) => {
      switch (gameUpdate.type) {
        case 'end':
          animations.stopGameHighlight(gameUpdate.gameIndex);
          break;
        case 'goal':
          animations.highlightGoal(gameUpdate.classModifier, gameUpdate.gameIndex);
          break;
        case 'start':
          animations.highlightGame(gameUpdate.gameIndex);
          break;
        default:
          throw new Error(`Unknown game update type ${(gameUpdate as { type: string }).type}`);
      }
    },
  });

  // Clear any active game focus highlights since skipping/resetting bypasses individual game 'end' events
  scores$
    .map((scores) =>
      xs
        .merge(
          actions.backToStart$,
          actions.nextPeriod$,
          actions.previousPeriod$,
          actions.skipToEnd$,
        )
        .mapTo(scores),
    )
    .flatten()
    .addListener({
      next: (scores) => {
        scores.games.forEach((_, gameIndex) => {
          animations.stopGameHighlight(gameIndex);
        });
      },
    });

  const currentGoals$ = scores$
    .filter((scores) => scores.games.length > 0)
    .map((scores) => {
      const initialGameGoals = Array.from<ArrayLike<never>, Goal[]>(
        { length: scores.games.length },
        () => [],
      );
      const goalsByGame = Array.from<ArrayLike<never>, Goal[]>(
        { length: scores.games.length },
        () => [],
      );
      const goalsByPeriodEnd = new Map<Period, Goal[][]>();
      gameEvents(scores.games).forEach((event) => {
        if (event.type === 'game-update' && event.update.type === 'goal') {
          const { gameIndex, goal } = event.update;
          goalsByGame[gameIndex] = goalsByGame[gameIndex].concat(goal);
        } else if (event.type === 'period-end') {
          goalsByPeriodEnd.set(
            event.period,
            goalsByGame.map((gameGoals) => [...gameGoals]),
          );
        }
      });
      const finalGameGoals = goalsByGame;

      return clock.events$.fold((currentGoals, event) => {
        if (!event) {
          return initialGameGoals;
        }
        if (event.type === 'period-end') {
          return goalsByPeriodEnd.get(event.period) ?? currentGoals;
        }
        if (event.type === 'pre-summary') {
          return finalGameGoals;
        }
        if (event.type === 'game-update' && event.update.type === 'goal') {
          const { gameIndex, goal } = event.update;
          return [
            ...currentGoals.slice(0, gameIndex),
            currentGoals[gameIndex].concat(goal),
            ...currentGoals.slice(gameIndex + 1),
          ];
        }
        return currentGoals;
      }, initialGameGoals);
    })
    .flatten();

  const gameDisplays$ = getGameDisplays$(clock.events$, scores$);

  const games$ = xs
    .combine(scores$, currentGoals$.startWith([]), gameDisplays$.startWith([]), actions.status$)
    // Wait until game states reach internal consistency
    .filter(
      ([scores, currentGoals, gameDisplays]) =>
        scores.games.length === currentGoals.length && scores.games.length === gameDisplays.length,
    )
    .filter(([scores, , , status]) => scores.games.length === 0 || status.state !== 'fetching')
    .map<[Scores, Goal[][], GameDisplay[], FetchStatus]>(
      ([scores, currentGoals, gameDisplays, status]) =>
        status.state === 'done'
          ? [scores, currentGoals, gameDisplays, status]
          : [{ games: [] }, [], [], status],
    )
    .debug(debugFn('games$'));

  return xs
    .combine(
      games$,
      actions.initialAnimation$,
      actions.isPlaying$,
      clock.DOM.startWith(span('.clock')),
      clock.events$.startWith(null),
    )
    .map<State>(
      ([
        [scores, currentGoals, gameDisplays, status],
        initialAnimation,
        isPlaying,
        clockVtree,
        clockEvent,
      ]) => ({
        scores,
        currentGoals,
        gameDisplays,
        status,
        initialAnimation,
        isPlaying,
        clockVtree,
        event: clockEvent,
        haveGamesStarted: scores.games.some((game) =>
          ['FINAL', 'LIVE'].includes(game.status.state),
        ),
      }),
    )
    .debug(debugFn('model$'));
}

function view(state$: Stream<State>): Stream<VNode> {
  return state$.map(
    ({
      scores,
      currentGoals,
      initialAnimation,
      isPlaying,
      status,
      clockVtree,
      event,
      gameDisplays,
      haveGamesStarted,
    }) => {
      const showGamesLeft = shouldShowGamesLeft(scores.games);

      return div([
        Header({
          clockVtree,
          date: scores.date,
          event,
        }),
        main(
          renderScores({
            currentGoals,
            gameDisplays,
            games: scores.games,
            showGamesLeft,
            status,
          }),
        ),
        PlaybackControls({ event, haveGamesStarted, initialAnimation, isPlaying }),
      ]);
    },
  );
}

function renderScores(
  state: Pick<State, 'currentGoals' | 'gameDisplays' | 'status'> & {
    games: Scores['games'];
    showGamesLeft: boolean;
  },
): VNode {
  const gameAnimationIndexes = getGameAnimationIndexes(state.games.length);
  const scoreListClass = classNames({
    '.score-list': true,
    '.score-list--single-game': state.games.length === 1,
  }).replace(/\s/g, '');
  const statusClass = classNames({
    '.fade-in': state.status.state === 'fetching',
    '.fade-in-fast.nope-animation': state.status.state === 'done',
    '.fade-out': state.status.state === 'transitioning',
  }).replace(/\s/g, '');
  const loader = span(
    '.loader',
    '...'.split('').map((c) => span('', c)),
  );

  return state.games.length > 0
    ? div(
        scoreListClass,
        state.games.map((game, index) =>
          Game(
            state.gameDisplays[index],
            game,
            state.currentGoals[index] || [],
            gameAnimationIndexes[index],
            { showGamesLeft: state.showGamesLeft },
          ),
        ),
      )
    : div(
        `.status${statusClass}`,
        state.status.messages && state.status.messages.length > 0
          ? state.status.messages.map((message, index, messages) => {
              const classModifier = index > 0 ? '.additional-message' : '';
              const isLast = index === messages.length - 1;
              return div(
                `.status__message${classModifier}`,
                isLast && state.status.state !== 'done' ? [message, loader] : [message],
              );
            })
          : state.status.state === 'done'
            ? []
            : [loader],
      );
}
