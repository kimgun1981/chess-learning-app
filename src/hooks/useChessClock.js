import { useCallback, useEffect, useRef, useState } from 'react';
import { playGameSound, vibrate } from '../chess/audio.js';
import { remainingClockMilliseconds } from '../chess/rules.js';

export function useChessClock({
  initialTimeControl,
  timeControl,
  active,
  turn,
  isOver,
  soundEnabled,
  moveTrigger,
}) {
  const [whiteTime, setWhiteTime] = useState(initialTimeControl);
  const [blackTime, setBlackTime] = useState(initialTimeControl);
  const [timedOut, setTimedOut] = useState(null);

  const timerInterval = useRef(null);
  const wakeLock = useRef(null);
  const lastLowTimeAlert = useRef('');
  const clock = useRef({
    w:initialTimeControl * 1000,
    b:initialTimeControl * 1000,
    active:null,
    startedAt:null,
  });

  useEffect(() => {
    window.clearInterval(timerInterval.current);
    clock.current.active = null;
    clock.current.startedAt = null;
    if (!active || timeControl === 0 || isOver) return undefined;

    const activeColor = turn;
    const startedAt = Date.now();
    const startingMilliseconds = clock.current[activeColor];
    clock.current.active = activeColor;
    clock.current.startedAt = startedAt;

    const updateClock = () => {
      const remaining = remainingClockMilliseconds(startingMilliseconds, startedAt);
      const nextSeconds = Math.ceil(remaining / 1000);
      const setTime = activeColor === 'w' ? setWhiteTime : setBlackTime;
      setTime(previous => (previous === nextSeconds ? previous : nextSeconds));
      if (remaining <= 0) {
        clock.current[activeColor] = 0;
        clock.current.active = null;
        clock.current.startedAt = null;
        window.clearInterval(timerInterval.current);
        setTimedOut(activeColor);
      }
    };

    updateClock();
    timerInterval.current = window.setInterval(updateClock, 100);

    return () => {
      window.clearInterval(timerInterval.current);
      if (clock.current.active === activeColor && clock.current.startedAt === startedAt) {
        clock.current[activeColor] = remainingClockMilliseconds(startingMilliseconds, startedAt);
        clock.current.active = null;
        clock.current.startedAt = null;
      }
    };
  }, [active, timeControl, isOver, turn, moveTrigger]);

  useEffect(() => {
    if (!active || timeControl === 0 || isOver) return;
    const remaining = turn === 'w' ? whiteTime : blackTime;
    if (remaining > 10 || remaining <= 0) return;
    const alertKey = `${turn}-${remaining}`;
    if (lastLowTimeAlert.current === alertKey) return;
    lastLowTimeAlert.current = alertKey;
    playGameSound(soundEnabled, 'warning');
    if (remaining <= 5) vibrate(35);
  }, [active, timeControl, isOver, turn, whiteTime, blackTime, soundEnabled]);

  useEffect(() => {
    if (!active || !navigator.wakeLock?.request) return undefined;
    let cancelled = false;

    const requestWakeLock = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) await lock.release();
        else {
          wakeLock.current = lock;
          lock.addEventListener('release', () => {
            if (wakeLock.current === lock) wakeLock.current = null;
          });
        }
      } catch {
        // Some devices or battery-saver modes do not allow Wake Lock.
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && (!wakeLock.current || wakeLock.current.released)) {
        requestWakeLock();
      }
    };

    requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      wakeLock.current?.release().catch(() => {});
      wakeLock.current = null;
    };
  }, [active]);

  useEffect(() => () => {
    window.clearInterval(timerInterval.current);
  }, []);

  const settleClockBeforeMove = useCallback((activeColor) => {
    if (timeControl === 0) return true;
    if (clock.current.active !== activeColor || clock.current.startedAt === null) {
      return clock.current[activeColor] > 0;
    }
    const now = Date.now();
    const remaining = remainingClockMilliseconds(clock.current[activeColor], clock.current.startedAt, now);
    clock.current[activeColor] = remaining;
    clock.current.startedAt = now;
    (activeColor === 'w' ? setWhiteTime : setBlackTime)(Math.ceil(remaining / 1000));
    if (remaining <= 0) {
      setTimedOut(activeColor);
      return false;
    }
    return true;
  }, [timeControl]);

  const snapshotClockMs = useCallback(() => {
    const now = Date.now();
    const whiteTimeMs = clock.current.active === 'w' && clock.current.startedAt !== null
      ? remainingClockMilliseconds(clock.current.w, clock.current.startedAt, now)
      : clock.current.w;
    const blackTimeMs = clock.current.active === 'b' && clock.current.startedAt !== null
      ? remainingClockMilliseconds(clock.current.b, clock.current.startedAt, now)
      : clock.current.b;
    return { whiteTimeMs, blackTimeMs };
  }, []);

  const resetClock = useCallback((nextTimeControl) => {
    const milliseconds = nextTimeControl * 1000;
    window.clearInterval(timerInterval.current);
    lastLowTimeAlert.current = '';
    clock.current = { w:milliseconds, b:milliseconds, active:null, startedAt:null };
    setWhiteTime(nextTimeControl);
    setBlackTime(nextTimeControl);
    setTimedOut(null);
  }, []);

  const loadClock = useCallback(({ whiteTimeMs, blackTimeMs }) => {
    window.clearInterval(timerInterval.current);
    lastLowTimeAlert.current = '';
    clock.current = { w:whiteTimeMs, b:blackTimeMs, active:null, startedAt:null };
    setWhiteTime(Math.ceil(whiteTimeMs / 1000));
    setBlackTime(Math.ceil(blackTimeMs / 1000));
    setTimedOut(null);
  }, []);

  return {
    whiteTime,
    blackTime,
    timedOut,
    settleClockBeforeMove,
    snapshotClockMs,
    resetClock,
    loadClock,
  };
}
