import type { VNode } from '@cycle/dom';
import { describe, expect, it } from 'vitest';
import xs from 'xstream';

import { GAME_PRE_SUMMARY_PAUSE_EVENT_COUNT } from '../events/constants';
import { scoresAllRegularTime } from '../test/data';
import type { GameEvent } from '../types';
import Clock from './clock';

describe('Clock', () => {
  it('should skip pre-summary pause when skipping to end while paused', async () => {
    const isPlaying$ = xs.create<boolean>();
    const skipToEnd$ = xs.create<null>();
    const clock = Clock({
      backToStart$: xs.never(),
      isPlaying$: isPlaying$.startWith(false),
      nextPeriod$: xs.never(),
      previousPeriod$: xs.never(),
      props$: xs.of({ interval: 5 }),
      scores$: xs.of(scoresAllRegularTime.games),
      skipToEnd$,
    });

    const events: (GameEvent | null)[] = [];
    await new Promise<void>((resolve, reject) => {
      clock.events$.addListener({
        complete: resolve,
        error: reject,
        next: (event) => {
          events.push(event);
          if (event?.type === 'pre-summary') {
            setTimeout(() => isPlaying$.shamefullySendNext(true), 0);
          }
          if (event?.type === 'summary') {
            resolve();
          }
        },
      });

      skipToEnd$.shamefullySendNext(null);
    });

    expect(events.map((event) => event?.type)).toEqual(['pre-summary', 'summary']);
  });

  it('should keep pre-summary pause when skipping to end while playing', async () => {
    const isPlaying$ = xs.of(true);
    const skipToEnd$ = xs.create<null>();
    const clock = Clock({
      backToStart$: xs.never(),
      isPlaying$,
      nextPeriod$: xs.never(),
      previousPeriod$: xs.never(),
      props$: xs.of({ interval: 5 }),
      scores$: xs.of(scoresAllRegularTime.games),
      skipToEnd$,
    });

    const events: (GameEvent | null)[] = [];
    let startTime = 0;
    let summaryDelayMs = 0;

    await new Promise<void>((resolve, reject) => {
      clock.events$.addListener({
        complete: resolve,
        error: reject,
        next: (event) => {
          events.push(event);
          if (event?.type === 'start') {
            skipToEnd$.shamefullySendNext(null);
          }
          if (event?.type === 'pre-summary') {
            startTime = Date.now();
          }
          if (event?.type === 'summary') {
            summaryDelayMs = Date.now() - startTime;
            resolve();
          }
        },
      });
    });

    expect(events.map((event) => event?.type)).toEqual(['start', 'pre-summary', 'summary']);
    expect(summaryDelayMs).toBeGreaterThanOrEqual(GAME_PRE_SUMMARY_PAUSE_EVENT_COUNT * 4);
  });

  it('should reset to initial state when backToStart$ emits even after reaching end', async () => {
    const backToStart$ = xs.create<null>();
    const isPlaying$ = xs.create<boolean>();
    const skipToEnd$ = xs.create<null>();
    const clock = Clock({
      backToStart$,
      isPlaying$: isPlaying$.startWith(true),
      nextPeriod$: xs.never(),
      previousPeriod$: xs.never(),
      props$: xs.of({ interval: 1 }),
      scores$: xs.of(scoresAllRegularTime.games),
      skipToEnd$,
    });

    const events: (GameEvent | null)[] = [];
    let hasReset = false;

    await new Promise<void>((resolve, reject) => {
      clock.events$.addListener({
        error: reject,
        next: (event) => {
          events.push(event);
          if (!hasReset && event?.type === 'start') {
            skipToEnd$.shamefullySendNext(null);
          } else if (!hasReset && event?.type === 'end') {
            hasReset = true;
            setTimeout(() => backToStart$.shamefullySendNext(null), 10);
          } else if (hasReset && event === null) {
            isPlaying$.shamefullySendNext(true);
          } else if (hasReset && event?.type === 'start') {
            resolve();
          }
        },
      });
    });

    expect(events.map((event) => event?.type ?? null)).toEqual([
      'start',
      'pre-summary',
      'summary',
      'end',
      null,
      'start',
    ]);
  });

  it('should skip forward and backward between period-end events', () => {
    const nextPeriod$ = xs.create<null>();
    const previousPeriod$ = xs.create<null>();
    const clock = Clock({
      backToStart$: xs.never(),
      isPlaying$: xs.of(false),
      nextPeriod$,
      previousPeriod$,
      props$: xs.of({ interval: 5 }),
      scores$: xs.of(scoresAllRegularTime.games),
      skipToEnd$: xs.never(),
    });

    const events: (GameEvent | null)[] = [];
    clock.events$.addListener({
      next: (event) => {
        events.push(event);
      },
    });

    nextPeriod$.shamefullySendNext(null);
    nextPeriod$.shamefullySendNext(null);
    nextPeriod$.shamefullySendNext(null);
    nextPeriod$.shamefullySendNext(null);
    previousPeriod$.shamefullySendNext(null);
    previousPeriod$.shamefullySendNext(null);
    previousPeriod$.shamefullySendNext(null);
    previousPeriod$.shamefullySendNext(null);

    expect(
      events.map((event) =>
        event?.type === 'period-end' ? `period-end-${event.period}` : (event?.type ?? null),
      ),
    ).toEqual([
      'period-end-1',
      'period-end-2',
      'period-end-3',
      'pre-summary',
      'period-end-3',
      'period-end-2',
      'period-end-1',
      null,
    ]);
  });

  it('should skip to the previous period-end event after reaching end', async () => {
    const isPlaying$ = xs.of(true);
    const previousPeriod$ = xs.create<null>();
    const skipToEnd$ = xs.create<null>();
    const clock = Clock({
      backToStart$: xs.never(),
      isPlaying$,
      nextPeriod$: xs.never(),
      previousPeriod$,
      props$: xs.of({ interval: 1 }),
      scores$: xs.of(scoresAllRegularTime.games),
      skipToEnd$,
    });

    const events: (GameEvent | null)[] = [];
    let hasRewound = false;

    await new Promise<void>((resolve, reject) => {
      clock.events$.addListener({
        error: reject,
        next: (event) => {
          events.push(event);
          if (!hasRewound && event?.type === 'start') {
            skipToEnd$.shamefullySendNext(null);
          } else if (!hasRewound && event?.type === 'end') {
            hasRewound = true;
            setTimeout(() => previousPeriod$.shamefullySendNext(null), 10);
          } else if (hasRewound && event?.type === 'period-end') {
            resolve();
          }
        },
      });
    });

    const lastEvent = events[events.length - 1];
    expect(lastEvent?.type).toBe('period-end');
    if (lastEvent?.type === 'period-end') {
      expect(lastEvent.period).toBe(3);
    }
  });

  it('should key period-end labels by period so fade-in re-triggers when skipping', () => {
    const nextPeriod$ = xs.create<null>();
    const previousPeriod$ = xs.create<null>();
    const clock = Clock({
      backToStart$: xs.never(),
      isPlaying$: xs.of(false),
      nextPeriod$,
      previousPeriod$,
      props$: xs.of({ interval: 5 }),
      scores$: xs.of(scoresAllRegularTime.games),
      skipToEnd$: xs.never(),
    });

    const vnodes: VNode[] = [];
    clock.DOM.addListener({
      next: (vnode) => {
        vnodes.push(vnode);
      },
    });

    nextPeriod$.shamefullySendNext(null);
    nextPeriod$.shamefullySendNext(null);
    previousPeriod$.shamefullySendNext(null);

    const periodLabelKeys = vnodes.map((vnode) => {
      const periodWrapper = vnode.children?.[0] as VNode | undefined;
      const periodLabel = periodWrapper?.children?.[0] as VNode | undefined;
      return periodLabel?.key;
    });

    expect(periodLabelKeys).toEqual([1, 2, 1]);
  });
});
