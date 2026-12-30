import { span, type VNode } from '@cycle/dom';
import xs, { type Stream } from 'xstream';

import { PERIOD_OVERTIME, PERIOD_SHOOTOUT } from '../events/constants';
import gameEvents from '../events/game-events';
import type { Game, GameEvent, GameEventClockTime, PauseEvent, Period } from '../types';

type Sources = {
  backToStart$: Stream<null>;
  isPlaying$: Stream<boolean>;
  nextPeriod$: Stream<null>;
  previousPeriod$: Stream<null>;
  props$: Stream<{ interval: number }>;
  scores$: Stream<Game[]>;
  skipToEnd$: Stream<null>;
};

type Sinks = {
  DOM: Stream<VNode>;
  events$: Stream<GameEvent | null>;
};

type Actions = Sources;

type StepState = {
  event: GameEvent | PauseEvent | null;
  index: number;
  visibleIndex: number;
};

export default function Clock(sources: Sources): Sinks {
  const state$ = model(intent(sources));
  return {
    DOM: view(state$),
    events$: state$,
  };
}

function intent(sources: Sources): Actions {
  const { backToStart$, isPlaying$, nextPeriod$, previousPeriod$, props$, scores$, skipToEnd$ } =
    sources;
  return { backToStart$, isPlaying$, nextPeriod$, previousPeriod$, props$, scores$, skipToEnd$ };
}

function model(actions: Actions): Stream<GameEvent | null> {
  const ticks$ = actions.props$.map((props) => xs.periodic(props.interval)).flatten();
  const playingTicks$ = actions.isPlaying$
    .map((isPlaying) => (isPlaying ? ticks$.mapTo({ type: 'tick' as const }) : xs.empty()))
    .flatten();
  const skips$ = actions.isPlaying$
    .map((isPlaying) => actions.skipToEnd$.mapTo({ type: 'skip' as const, isPlaying }))
    .flatten();
  const nextPeriods$ = actions.isPlaying$
    .map((isPlaying) => actions.nextPeriod$.mapTo({ type: 'next-period' as const, isPlaying }))
    .flatten();
  const previousPeriods$ = actions.previousPeriod$.mapTo({ type: 'previous-period' as const });
  const step$ = xs.merge(playingTicks$, skips$, nextPeriods$, previousPeriods$);

  const events$ = actions.scores$.map((scores) => gameEvents(scores));

  return events$
    .map((events) => {
      const periodEndIndexes = events.reduce<number[]>((indexes, event, index) => {
        if (event.type === 'period-end') {
          indexes.push(index);
        }
        return indexes;
      }, []);
      const preSummaryIndex = events.findIndex((event) => event.type === 'pre-summary');
      const summaryIndex = events.findIndex((event) => event.type === 'summary');

      const skipToEndState = (state: StepState, isPlaying: boolean): StepState => {
        if (preSummaryIndex === -1 || state.index >= preSummaryIndex) {
          return { ...state, event: null };
        }
        const nextIndex =
          !isPlaying && summaryIndex > preSummaryIndex ? summaryIndex - 1 : preSummaryIndex;
        return { event: events[preSummaryIndex], index: nextIndex, visibleIndex: preSummaryIndex };
      };

      return actions.backToStart$
        .mapTo(true)
        .startWith(false)
        .map((isReset) => {
          const playbackEvents$ = step$
            .fold(
              (state, step): StepState => {
                if (step.type === 'skip') {
                  return skipToEndState(state, step.isPlaying);
                }
                if (step.type === 'next-period') {
                  const nextPeriodEndIndex = periodEndIndexes.find((index) => index > state.index);
                  if (nextPeriodEndIndex === undefined) {
                    return skipToEndState(state, step.isPlaying);
                  }
                  return {
                    event: events[nextPeriodEndIndex],
                    index: nextPeriodEndIndex,
                    visibleIndex: nextPeriodEndIndex,
                  };
                }
                if (step.type === 'previous-period') {
                  const previousPeriodEndIndex = [...periodEndIndexes]
                    .reverse()
                    .find((index) => index < state.visibleIndex);
                  if (previousPeriodEndIndex === undefined) {
                    return { event: null, index: -1, visibleIndex: -1 };
                  }
                  return {
                    event: events[previousPeriodEndIndex],
                    index: previousPeriodEndIndex,
                    visibleIndex: previousPeriodEndIndex,
                  };
                }
                const nextIndex = state.index + 1;
                if (nextIndex >= events.length) {
                  return { ...state, event: null };
                }
                const nextEvent = events[nextIndex] ?? null;
                return {
                  event: nextEvent,
                  index: nextIndex,
                  visibleIndex:
                    nextEvent && nextEvent.type !== 'pause' ? nextIndex : state.visibleIndex,
                };
              },
              { event: null, index: -1, visibleIndex: -1 } as StepState,
            )
            .drop(1)
            .filter(({ event, index }) => (!!event && event.type !== 'pause') || index === -1)
            .map<GameEvent | null>(({ event }) => (event && event.type !== 'pause' ? event : null));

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
    return span('.fade-in', { key: event.period }, renderPeriodEnd(event.period));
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
