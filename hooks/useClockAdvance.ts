/**
 * useClockAdvance
 *
 * Lets the coach move the game clock forward to catch up with the gym
 * scoreboard, in two ways:
 * - the row opened from the clock: taps add up in a preview, then get applied;
 * - the fast-forward button: time runs faster while held, applied on release.
 *
 * The clock can never go back: a lower elapsed time would put new actions before
 * the ones already recorded, which would corrupt the replay used for +/- and
 * playing time.
 */
import { useEffect, useRef, useState } from "react";
import { FAST_FORWARD_STEP_SECONDS, FAST_FORWARD_TICK_MS } from "../constants/liveMatchConstants";

interface UseClockAdvanceParams {
  /** Remaining time in the period, in seconds */
  timer: number;
  isRunning: boolean;
  setIsRunning: (isRunning: boolean) => void;
  /** Called when a running clock gets stopped to be moved forward */
  onPause: () => void;
  /** Receives the new remaining time, in seconds */
  onApply: (remainingSeconds: number) => void;
}

export interface ClockAdvanceControls {
  /** Whether the row of steps is shown */
  isOpen: boolean;
  /** Remaining time to display: the preview while advancing, the clock otherwise */
  displayedTimer: number;
  open: () => void;
  add: (seconds: number) => void;
  apply: () => void;
  /** Drop the preview and restore the clock as it was before opening */
  cancel: () => void;
  /** Close without touching the clock (another control takes over) */
  dismiss: () => void;
  startHold: () => void;
  endHold: () => void;
}

type AdvanceMode = "row" | "hold";

export function useClockAdvance({
  timer,
  isRunning,
  setIsRunning,
  onPause,
  onApply,
}: UseClockAdvanceParams): ClockAdvanceControls {
  const [mode, setMode] = useState<AdvanceMode | null>(null);
  const [pendingSeconds, setPendingSeconds] = useState(0);

  // Read by the hold interval and by a release that comes before the next render
  const modeRef = useRef<AdvanceMode | null>(null);
  const pendingRef = useRef(0);
  const timerRef = useRef(timer);
  timerRef.current = timer;
  const wasRunningRef = useRef(false);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopHoldInterval = () => {
    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    holdIntervalRef.current = null;
  };

  useEffect(() => stopHoldInterval, []);

  const begin = (nextMode: AdvanceMode) => {
    wasRunningRef.current = isRunning;
    if (isRunning) {
      setIsRunning(false);
      onPause();
    }
    modeRef.current = nextMode;
    setMode(nextMode);
  };

  const dismiss = () => {
    stopHoldInterval();
    modeRef.current = null;
    pendingRef.current = 0;
    setMode(null);
    setPendingSeconds(0);
  };

  const open = () => {
    if (modeRef.current || timer <= 0) return;
    begin("row");
  };

  const add = (seconds: number) => {
    if (!modeRef.current) return;
    pendingRef.current = Math.min(pendingRef.current + seconds, timerRef.current);
    setPendingSeconds(pendingRef.current);
  };

  const cancel = () => {
    dismiss();
    if (wasRunningRef.current) setIsRunning(true);
  };

  const apply = () => {
    if (!modeRef.current) return;
    const remaining = timerRef.current - pendingRef.current;
    if (pendingRef.current > 0) onApply(remaining);
    dismiss();
    if (wasRunningRef.current && remaining > 0) setIsRunning(true);
  };

  const startHold = () => {
    if (holdIntervalRef.current || timer <= 0) return;
    // With the row open, holding feeds its preview, still to be applied or cancelled
    if (!modeRef.current) begin("hold");
    add(FAST_FORWARD_STEP_SECONDS);
    holdIntervalRef.current = setInterval(
      () => add(FAST_FORWARD_STEP_SECONDS),
      FAST_FORWARD_TICK_MS,
    );
  };

  const endHold = () => {
    stopHoldInterval();
    if (modeRef.current === "hold") apply();
  };

  return {
    isOpen: mode === "row",
    displayedTimer: Math.max(timer - pendingSeconds, 0),
    open,
    add,
    apply,
    cancel,
    dismiss,
    startHold,
    endHold,
  };
}
