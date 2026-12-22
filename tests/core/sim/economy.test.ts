import { describe, expect, it } from 'vitest';
import { BUILDINGS, NODES, SPECIAL_NODES, SPELL_POINTS } from '../../../src/config/balance';
import { nodeCapacity, sidePointsRate, troopRate } from '../../../src/core/sim/economy';
import { lineWorld, run } from '../helpers';

describe('troop production', () => {
  it.each(['small', 'medium', 'large'] as const)('%s node produces its base rate per second', (size) => {
    const world = lineWorld({ P: { size, troops: 0 } });
    run(world, 10); // 1 second
    expect(world.nodes.P!.troops).toBeCloseTo(NODES[size].troopsPerSec, 6);
  });

  it('stops at capacity', () => {
    const world = lineWorld({ P: { troops: NODES.small.capacity - 0.1 } });
    run(world, 50);
    expect(world.nodes.P!.troops).toBe(NODES.small.capacity);
  });

  it('does not reduce a node filled above capacity', () => {
    const world = lineWorld({ P: { troops: 100 } });
    run(world, 10);
    expect(world.nodes.P!.troops).toBe(100);
  });

  it('neutral nodes do not produce troops, even with barracks', () => {
    const world = lineWorld({ N: { troops: 5, building: { type: 'barracks' } } });
    run(world, 50);
    expect(world.nodes.N!.troops).toBe(5);
    expect(troopRate(world.nodes.N!, world.sides.player.modifiers)).toBe(0);
  });

  it('barracks (one level) multiply production and add capacity', () => {
    const world = lineWorld({ P: { troops: 0, building: { type: 'barracks' } } });
    const p = world.nodes.P!;
    expect(nodeCapacity(p)).toBe(NODES.small.capacity + BUILDINGS.barracks.extraCapacity);
    expect(troopRate(p, world.sides.player.modifiers)).toBeCloseTo(NODES.small.troopsPerSec * BUILDINGS.barracks.productionMult);
  });

  it('applies the side production multiplier (enemy productionMult from level)', () => {
    const world = lineWorld({ E: { troops: 0 } }, { enemy: { productionMult: 0.7, aiThinkMs: 1000, aggression: 0.5 } });
    run(world, 10);
    expect(world.nodes.E!.troops).toBeCloseTo(NODES.small.troopsPerSec * 0.7, 6);
  });
});

describe('spell points (GDD 3.7)', () => {
  it('a battle starts with SPELL_POINTS.start for every side', () => {
    const world = lineWorld();
    for (const side of ['player', 'enemy', 'enemy2'] as const) expect(world.sides[side].points).toBe(SPELL_POINTS.start);
  });

  it('come with time at a flat rate, whatever the nodes', () => {
    const world = lineWorld({ P: { size: 'large' }, N: { owner: 'player' } });
    run(world, 10);
    expect(world.sides.player.points).toBeCloseTo(SPELL_POINTS.start + SPELL_POINTS.perSec, 6);
    expect(world.sides.enemy.points).toBeCloseTo(SPELL_POINTS.start + SPELL_POINTS.perSec, 6);
  });

  it('come faster with every altar the side holds; a neutral altar helps nobody', () => {
    const one = lineWorld({ N: { owner: 'player', kind: 'altar' } });
    expect(sidePointsRate(one, 'player')).toBeCloseTo(SPELL_POINTS.perSec * SPECIAL_NODES.altar.pointsMult, 9);
    expect(sidePointsRate(one, 'enemy')).toBeCloseTo(SPELL_POINTS.perSec, 9);
    const two = lineWorld({ P: { kind: 'altar' }, N: { owner: 'player', kind: 'altar' } });
    expect(sidePointsRate(two, 'player')).toBeCloseTo(SPELL_POINTS.perSec * (1 + 2 * (SPECIAL_NODES.altar.pointsMult - 1)), 9);
    const neutral = lineWorld({ N: { kind: 'altar' } });
    expect(sidePointsRate(neutral, 'player')).toBeCloseTo(SPELL_POINTS.perSec, 9);
  });

  it('match the rate actually produced', () => {
    const world = lineWorld({ N: { owner: 'player', kind: 'altar' } });
    const rate = sidePointsRate(world, 'player');
    const before = world.sides.player.points;
    run(world, 10);
    expect(world.sides.player.points - before).toBeCloseTo(rate, 6);
  });
});
