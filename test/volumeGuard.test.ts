import { describe, expect, it } from 'vitest';
import { evaluate, liveLimit, raiseCap } from '@shared/volumeGuard.ts';

describe('volumeGuard', () => {
  it('never restricts lowering', () => {
    expect(evaluate(70, 40)).toEqual({ value: 40, confirm: false });
  });
  it('allows small steps at any level', () => {
    expect(evaluate(52, 57)).toEqual({ value: 57, confirm: false });
    expect(evaluate(95, 100)).toEqual({ value: 100, confirm: false });
  });
  it('quietly clamps big jumps at low volume', () => {
    expect(evaluate(4, 25)).toEqual({ value: 14, confirm: false });
    expect(evaluate(20, 45)).toEqual({ value: 40, confirm: false });
  });
  it('confirms jumps ending above the threshold', () => {
    expect(evaluate(40, 55)).toEqual({ value: 55, confirm: true });
    expect(evaluate(30, 90)).toEqual({ value: 60, confirm: true });
  });
  it('computes cap and live limit', () => {
    expect(raiseCap(4)).toBe(14);
    expect(raiseCap(30)).toBe(60);
    expect(liveLimit(30)).toBe(50);
    expect(liveLimit(4)).toBe(14);
    expect(liveLimit(70)).toBe(75);
  });
});
