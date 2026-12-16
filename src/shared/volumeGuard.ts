/**
 * Volume safety guard. Only ever restricts RAISING the volume.
 *
 * All knobs live in VOLUME_TUNING so they are easy to adjust.
 */
export const VOLUME_TUNING = {
  /** Raises up to this many points are always allowed, no prompt, at any level. */
  smallStep: 5,
  /** A single action may raise the volume by at least this many points (quiet cap floor). */
  minRaiseAllowance: 10,
  /** A single action may raise the volume to at most current × this factor (quiet cap). */
  maxRaiseFactor: 2,
  /** Raises that end above this level (and are not a small step) need confirmation. */
  confirmAbove: 50,
  /** Pending confirmation reverts after this many ms. */
  confirmTimeoutMs: 8000,

  /** Wheel / trackpad input. */
  wheel: {
    /** Points per wheel notch / trackpad step. */
    step: 1,
    /** Multiplier while Shift is held. Keep ≤ smallStep so it never prompts. */
    shiftMultiplier: 5,
    /** deltaY (px) at or above which one event counts as one mouse-wheel notch. */
    notchMinDelta: 50,
    /** Trackpad: accumulated pixels needed per step. */
    trackpadPxPerStep: 15,
    /** Max steps applied from a single wheel event (limits inertia overshoot). */
    maxStepsPerEvent: 3,
  },

  /** Hold-to-repeat on the −/+ buttons. */
  repeat: { delayMs: 400, intervalMs: 80 },
  /** Fine mode (Shift held while dragging the slider): fraction of normal sensitivity. */
  fineDragFactor: 0.1,
  /** Throttle for live SOAP calls while moving. */
  sendThrottleMs: 100,
} as const;

export const MIN_VOLUME = 0;
export const MAX_VOLUME = 100;

export type Tuning = Pick<
  typeof VOLUME_TUNING,
  'smallStep' | 'minRaiseAllowance' | 'maxRaiseFactor' | 'confirmAbove'
>;

export interface GuardResult {
  /** Value to apply (target, possibly quietly clamped by the cap). */
  value: number;
  /** True if the user must confirm before `value` is sent. */
  confirm: boolean;
}

const clamp = (v: number) => Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, Math.round(v)));

/** Highest volume a single raise action may reach from `current`. */
export function raiseCap(current: number, t: Tuning = VOLUME_TUNING): number {
  const extra = Math.max(t.minRaiseAllowance, current * (t.maxRaiseFactor - 1));
  return clamp(current + extra);
}

export function evaluate(current: number, target: number, t: Tuning = VOLUME_TUNING): GuardResult {
  current = clamp(current);
  target = clamp(target);
  const jump = target - current;
  if (jump <= t.smallStep) return { value: target, confirm: false };

  const value = Math.min(target, raiseCap(current, t));
  const confirm = value > t.confirmAbove && value - current > t.smallStep;
  return { value, confirm };
}

/** Highest value that can be sent live (no confirmation) from `current`. */
export function liveLimit(current: number, t: Tuning = VOLUME_TUNING): number {
  current = clamp(current);
  return Math.min(raiseCap(current, t), Math.max(t.confirmAbove, current + t.smallStep));
}
