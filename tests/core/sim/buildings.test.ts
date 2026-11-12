import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../../src/config/balance';
import { validateLevel } from '../../../src/core/level/schema';
import { arriveUnit, towerRate } from '../../../src/core/sim/combat';
import { nodeCapacity } from '../../../src/core/sim/economy';
import { createWorld } from '../../../src/core/sim/World';
import { level, lineWorld, node } from '../helpers';

// GDD 3.4: buildings stand on the map from the level, have one level and are only captured; nobody builds.
describe('buildings on the map', () => {
  it('come from the level, the type only', () => {
    const world = lineWorld({ N: { building: { type: 'tower' } }, E: { building: { type: 'barracks' } } });
    expect(world.nodes.N!.building).toEqual({ type: 'tower' });
    expect(world.nodes.E!.building).toEqual({ type: 'barracks' });
    expect(world.nodes.P!.building).toBeNull();
  });

  it('have the numbers of the former level 2', () => {
    const world = lineWorld({ P: { building: { type: 'barracks' } }, N: { building: { type: 'tower' } } });
    expect(BUILDINGS.barracks).toMatchObject({ productionMult: 2, extraCapacity: 20 });
    expect(towerRate(world.nodes.N!)).toBe(2);
    expect(nodeCapacity(world.nodes.P!)).toBeGreaterThan(nodeCapacity(world.nodes.E!));
  });

  it('pass to whoever captures the node, intact', () => {
    for (const type of ['barracks', 'tower'] as const) {
      const world = lineWorld({ N: { troops: 0, building: { type } } });
      arriveUnit(world, 0, 'player', world.nodes.N!);
      expect(world.nodes.N!.owner, type).toBe('player');
      expect(world.nodes.N!.building, type).toEqual({ type });
      arriveUnit(world, 0, 'enemy', world.nodes.N!);
      arriveUnit(world, 0, 'enemy', world.nodes.N!);
      expect(world.nodes.N!.owner, type).toBe('enemy');
      expect(world.nodes.N!.building, type).toEqual({ type });
    }
  });

  it('a level with a stale building level, a mine or gold fields does not load', () => {
    const base = (extra: Record<string, unknown>) => ({
      ...level(
        [node('P', 0.1, 0.5, { owner: 'player', troops: 5 }), node('N', 0.5, 0.5), node('E', 0.9, 0.5, { owner: 'enemy', troops: 5 })],
        [
          ['P', 'N'],
          ['N', 'E'],
        ],
      ),
      ...extra,
    });
    const withBuilding = (building: unknown) => {
      const l = base({});
      (l.nodes[0] as unknown as Record<string, unknown>).building = building;
      return l;
    };
    expect(validateLevel(withBuilding({ type: 'barracks' })).ok).toBe(true);
    expect(validateLevel(withBuilding({ type: 'barracks', level: 2 })).ok).toBe(false);
    expect(validateLevel(withBuilding({ type: 'mine' })).ok).toBe(false);
    // Unknown fields are ignored, as before (old saves of levels do not matter: levels ship with the game).
    expect(createWorld(base({ playerStartGold: 20 })).sides.player.points).toBe(0);
  });
});
