import { describe, expect, it } from 'vitest';
import { BONUSES, STARS } from '../../../src/config/balance';
import { defaultProgress } from '../../../src/core/meta/Progress';
import { bestStars, recordStars, starChecks, starsFor, starTimeSec } from '../../../src/core/meta/stars';
import { canBuyUpgrade, defeatTip } from '../../../src/core/meta/tips';
import { parseSave } from '../../../src/core/save/SaveData';
import { level, node } from '../helpers';

const lvl = level([node('p', 0.1, 0.5, { owner: 'player' }), node('e', 0.9, 0.5, { owner: 'enemy' })], [['p', 'e']]);
const fast = (STARS.defaultTimeSec - 1) * 1000;
const slow = (STARS.defaultTimeSec + 1) * 1000;

describe('starsFor', () => {
  it('defeat gives no stars', () => {
    expect(starsFor({ won: false, timeMs: 0, lostOwnNode: false }, lvl)).toBe(0);
  });

  it.each([
    [fast, false, 3],
    [fast, true, 2],
    [slow, false, 2],
    [slow, true, 1],
  ])('victory in %i ms, lost a node: %s -> %i stars', (timeMs, lostOwnNode, expected) => {
    expect(starsFor({ won: true, timeMs, lostOwnNode }, lvl)).toBe(expected);
  });

  it('starChecks names each condition in order: won, fast, flawless', () => {
    expect(starChecks({ won: true, timeMs: slow, lostOwnNode: false }, lvl)).toEqual([true, false, true]);
    expect(starChecks({ won: true, timeMs: fast, lostOwnNode: true }, lvl)).toEqual([true, true, false]);
    expect(starChecks({ won: false, timeMs: fast, lostOwnNode: false }, lvl)).toEqual([false, false, false]);
  });

  it('uses the level time when set', () => {
    const custom = { ...lvl, starTimeSec: 60 };
    expect(starTimeSec(custom)).toBe(60);
    expect(starsFor({ won: true, timeMs: 61_000, lostOwnNode: false }, custom)).toBe(2);
    expect(starsFor({ won: true, timeMs: 60_000, lostOwnNode: false }, custom)).toBe(3);
  });
});

describe('recordStars', () => {
  it('keeps the best result only', () => {
    const p = defaultProgress();
    expect(recordStars(p, 'a', 2)).toBe(true);
    expect(recordStars(p, 'a', 1)).toBe(false);
    expect(bestStars(p, 'a')).toBe(2);
    expect(recordStars(p, 'a', 3)).toBe(true);
    expect(bestStars(p, 'a')).toBe(3);
    expect(bestStars(p, 'b')).toBe(0);
  });

  it('survives a save round-trip and drops bad values', () => {
    const save = parseSave({ version: 3, progress: { stars: { a: 3, b: 9, c: 'x', d: 0 } } });
    expect(save.progress.stars).toEqual({ a: 3, b: STARS.max });
    expect(parseSave({ version: 2, progress: {} }).progress.stars).toEqual({});
  });
});

describe('defeatTip', () => {
  it('suggests the Upgrades screen once it is open and the crystals buy a bonus; nothing else (no building tips)', () => {
    const p = defaultProgress();
    expect(canBuyUpgrade(p)).toBe(false);
    expect(defeatTip(p)).toBeNull();
    p.crystals = BONUSES.costBase;
    expect(canBuyUpgrade(p)).toBe(true);
    // Not open yet (before the first win on level 6): only open things are suggested (TUTORIAL.md T-3).
    expect(defeatTip(p)).toBeNull();
    p.completed = ['c01_l06'];
    expect(defeatTip(p)).toBe('upgrades');
  });
});
