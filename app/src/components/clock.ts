import { span, type VNode } from '@cycle/dom';
import xs, { type Stream } from 'xstream';

import { PERIOD_OVERTIME, PERIOD_SHOOTOUT } from '../events/constants';
import gameEvents from '../events/game-events';
import type { Game, GameEvent, GameEventClockTime, PauseEvent, Period } from '../types';

type Sources = {
  backToStart$: Stream<null>;
  isPlaying$: Stream<boolean>;
  props$: Stream<{ interval: number }>;
  scores$: Stream<Game[]>;
  skipToEnd$: Stream<null>;
};

type Sinks = {
  DOM: Stream<VNode>;
  events$: Stream<GameEvent | null>;
};

type Actions = Sources;

export default function Clock(sources: Sources): Sinks {
  const state$ = model(intent(sources));
  return {
    DOM: view(state$),
    events$: state$,
  };
}

function intent(sources: Sources): Actions {
  const { backToStart$, isPlaying$, props$, scores$, skipToEnd$ } = sources;
  return { backToStart$, isPlaying$, props$, scores$, skipToEnd$ };
}

function model(actions: Actions): Stream<GameEvent | null> {
  const ticks$ = actions.props$.map((props) => xs.periodic(props.interval)).flatten();
  const playingTicks$ = actions.isPlaying$
    .map((isPlaying) => (isPlaying ? ticks$.mapTo({ type: 'tick' as const }) : xs.empty()))
    .flatten();
  const skips$ = actions.isPlaying$
    .map((isPlaying) => actions.skipToEnd$.mapTo({ type: 'skip' as const, isPlaying }))
    .flatten();
  const step$ = xs.merge(playingTicks$, skips$);

  const events$ = actions.scores$.map((scores) => gameEvents(scores));

  return events$
    .map((events) => {
      const preSummaryIndex = events.findIndex((event) => event.type === 'pre-summary');
      const summaryIndex = events.findIndex((event) => event.type === 'summary');

      return actions.backToStart$
        .mapTo(true)
        .startWith(false)
        .map((isReset) => {
          const stepState$ = step$
            .fold(
              (state, step) => {
                if (step.type === 'skip') {
                  if (preSummaryIndex === -1 || state.index >= preSummaryIndex) {
                    return { index: state.index, event: null };
                  }
                  const nextIndex =
                    !step.isPlaying && summaryIndex > preSummaryIndex
                      ? summaryIndex - 1
                      : preSummaryIndex;
                  return { index: nextIndex, event: events[preSummaryIndex] };
                }
                const nextIndex = state.index + 1;
                return { index: nextIndex, event: events[nextIndex] ?? null };
              },
              { index: -1, event: null as GameEvent | PauseEvent | null },
            )
            .drop(1);
          const eventsEnd$ = stepState$.filter(({ index }) => index >= events.length);

          const playbackEvents$ = stepState$
            .endWhen(eventsEnd$)
            .map(({ event }) => event)
            .filter<GameEvent>((event): event is GameEvent => !!event && event.type !== 'pause')
            .map<GameEvent | null>((event) => event);

          return isReset ? playbackEvents$.startWith(null) : playbackEvents$;
        })
        .flatten();
    })
    .flatten();
}

function view(state$: Stream<GameEvent | null>) {
  return state$.map((event) => {
    if (!event) {
      return span('.clock');
    }
    const isUpdateEvent = ['clock', 'game-update'].includes(event.type);
    const animationClass = isUpdateEvent ? '.fade-in-fast' : '';
    return span(`.clock${animationClass}`, [
      span('.clock__period', renderPeriod(event)),
      isUpdateEvent ? span('.clock__time', renderTime(event as GameEventClockTime)) : '',
    ]);
  });
}

function renderPeriod(event: GameEvent): VNode | string {
  if (event.type === 'start') {
    return span('.fade-in', 'Starting...');
  }
  if (event.type === 'period-end') {
    return span('.fade-in', renderPeriodEnd(event.period));
  }
  if (event.type === 'end' || event.type === 'pre-summary' || event.type === 'summary') {
    return span(
      event.type === 'pre-summary' ? '.fade-in-fast' : '',
      event.inProgress ? 'In progress' : 'Final',
    );
  }
  return renderPeriodNumber(event.period as Period);
}

function renderPeriodEnd(period: Period): string {
  return `End of ${renderPeriodNumber(period)}`;
}

export function renderPeriodNumber(period: Period): string {
  switch (period) {
    case PERIOD_OVERTIME:
    case 4:
    case '4':
      return 'OT';
    case PERIOD_SHOOTOUT:
      return 'SO';
    case 1:
    case '1':
      return '1st';
    case 2:
    case '2':
      return '2nd';
    case 3:
    case '3':
      return '3rd';
    default:
      return `${Number(period) - 3}OT`;
  }
}

export function renderTime(clock: {
  minute?: number;
  second?: number;
  tenthOfASecond?: number;
}): string {
  if (clock.minute === undefined && clock.second === undefined) {
    return '';
  }

  const showTenthsOfASecond = clock.tenthOfASecond !== undefined;
  const minute = !showTenthsOfASecond ? `${clock.minute}:` : '';
  const second =
    (clock.second ?? 0) >= 10 || showTenthsOfASecond ? String(clock.second) : `0${clock.second}`;
  const tenthOfASecond = showTenthsOfASecond ? `.${clock.tenthOfASecond}` : '';
  return minute + second + tenthOfASecond;
}
