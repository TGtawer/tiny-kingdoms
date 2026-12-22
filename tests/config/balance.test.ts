import { describe, expect, it } from 'vitest';
import * as balance from '../../src/config/balance';

function numbers(value: unknown, path = ''): Array<[string, number]> {
  if (typeof value === 'number') return [[path, value]];
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => numbers(v, path ? `${path}.${k}` : k));
  }
  return [];
}

describe('balance config', () => {
  it('all numbers are finite', () => {
    for (const [path, n] of numbers(balance)) expect(Number.isFinite(n), path).toBe(true);
  });

  it('all numbers are positive except cooldown reductions and the start points (leader presets are checked below)', () => {
    for (const [path, n] of numbers(balance)) {
      if (path.startsWith('LEADERS.')) continue;
      // A battle starts with no spell points (GDD 3.7).
      if (path === 'SPELL_POINTS.start') {
        expect(n, path).toBe(0);
      } else if (path.endsWith('cooldownSec') && path.includes('SPELL_UPGRADES')) {
        expect(n, path).toBeLessThan(0);
      } else {
        expect(n, path).toBeGreaterThan(0);
      }
    }
  });

  it('leader presets are sane', () => {
    for (const [id, preset] of Object.entries(balance.LEADERS)) {
      expect(preset.aggression, id).toBeGreaterThanOrEqual(0);
      expect(preset.aggression, id).toBeLessThanOrEqual(1);
      expect(preset.thinkMs, id).toBeGreaterThan(0);
      for (const key of ['retaliateMs', 'attackAfterMs', 'weakenedBonus'] as const) {
        expect(preset[key], `${id}.${key}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('buildings have one level, with the numbers of the former level 2 (GDD 3.4)', () => {
    expect(balance.BUILDINGS.barracks.productionMult).toBe(2);
    expect(balance.BUILDINGS.barracks.extraCapacity).toBe(20);
    expect(balance.BUILDINGS.tower.shotsPerSec).toBe(2);
  });

  it('every spell costs points that the flat income gathers within a minute', () => {
    for (const id of balance.SPELL_IDS) {
      expect(balance.SPELLS[id].cost, id).toBeGreaterThan(0);
      expect(balance.SPELLS[id].cost / balance.SPELL_POINTS.perSec, id).toBeLessThanOrEqual(60);
    }
  });
});
