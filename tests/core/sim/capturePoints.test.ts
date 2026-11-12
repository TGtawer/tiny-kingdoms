import { describe, expect, it } from 'vitest';
import { SPELL_POINTS } from '../../../src/config/balance';
import { arriveUnit } from '../../../src/core/sim/combat';
import type { Owner, World } from '../../../src/core/sim/World';
import { lineWorld } from '../helpers';

/** `n` units of `owner` arriving at node `id` now; returns the last result. */
function arriveMany(world: World, id: string, n: number, owner: Owner = 'player') {
  let last = arriveUnit(world, 0, owner, world.nodes[id]!);
  for (let i = 1; i < n; i++) last = arriveUnit(world, 0, owner, world.nodes[id]!);
  return last;
}

describe('spell points for capturing a neutral node (GDD 3.7)', () => {
  it('any side gets SPELL_POINTS.neutralCapture at once for a neutral node', () => {
    for (const side of ['player', 'enemy'] as const) {
      const world = lineWorld({ N: { troops: 1 } });
      const points = world.sides[side].points;
      const result = arriveMany(world, 'N', 2, side);
      expect(result.outcome).toBe('captured');
      expect(result.capturePoints).toBe(SPELL_POINTS.neutralCapture);
      expect(world.sides[side].points).toBe(points + SPELL_POINTS.neutralCapture);
    }
  });

  it('a node taken from another side gives nothing, so a ping-pong is not farmed', () => {
    const world = lineWorld({ N: { troops: 0 } });
    arriveMany(world, 'N', 1, 'player');
    const player = world.sides.player.points;
    const enemy = world.sides.enemy.points;
    for (let i = 0; i < 5; i++) {
      expect(arriveMany(world, 'N', 2, 'enemy').capturePoints).toBe(0);
      expect(arriveMany(world, 'N', 2, 'player').capturePoints).toBe(0);
    }
    expect(world.sides.player.points).toBe(player);
    expect(world.sides.enemy.points).toBe(enemy);
  });

  it('an altar, a fortress and a bandit camp give the neutral points too', () => {
    for (const kind of ['altar', 'fortress', 'bandits'] as const) {
      const world = lineWorld({ N: { troops: 0, kind } });
      expect(arriveMany(world, 'N', 1).capturePoints, kind).toBe(SPELL_POINTS.neutralCapture);
    }
  });

  it('a node the bandits made neutral gives the points again; the bandits themselves get nothing', () => {
    const world = lineWorld({ N: { owner: 'player', troops: 0 } });
    const raid = arriveMany(world, 'N', 1, 'neutral');
    expect(raid).toMatchObject({ outcome: 'captured', capturePoints: 0 });
    expect(world.nodes.N!.owner).toBe('neutral');
    expect(arriveMany(world, 'N', 2).capturePoints).toBe(SPELL_POINTS.neutralCapture);
  });
});
