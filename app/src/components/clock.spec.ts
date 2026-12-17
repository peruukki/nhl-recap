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
});
