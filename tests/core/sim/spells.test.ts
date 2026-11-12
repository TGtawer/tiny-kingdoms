import { describe, expect, it } from 'vitest';
import { SPELL_POINTS, SPELLS, TICK_MS } from '../../../src/config/balance';
import { validate, type CastSpell } from '../../../src/core/sim/commands';
import { fireballKill, shieldTicks } from '../../../src/core/sim/spells';
import { step, type TickEvent } from '../../../src/core/sim/tick';
import { defaultModifiers } from '../../../src/core/sim/World';
import { freezeEconomy, lineWorld, placeUnit, run } from '../helpers';

const cast = (spell: CastSpell['spell'], nodeId: string): CastSpell => ({ type: 'cast', side: 'player', spell, nodeId });

/** Spell points one tick adds (they come with time, after the commands of the tick). */
const TICK_POINTS = (SPELL_POINTS.perSec * TICK_MS) / 1000;

function spellWorld(overrides: Parameters<typeof lineWorld>[0] = {}, points = 1000) {
  const world = freezeEconomy(lineWorld(overrides, {}, { player: { unlockedSpells: ['fireball', 'reinforcement', 'shield'] } }));
  world.sides.player.points = points;
  return world;
}

describe('fireball', () => {
  it('kills 40% of the garrison', () => {
    const world = spellWorld({ E: { troops: 30 } });
    step(world, [cast('fireball', 'E')]);
    expect(world.nodes.E!.troops).toBeCloseTo(30 * (1 - SPELLS.fireball.killShare));
    expect(world.sides.player.points).toBeCloseTo(1000 - SPELLS.fireball.cost + TICK_POINTS, 9);
  });

  it('kills at least minKill, but not more than present', () => {
    expect(fireballKill(5, defaultModifiers())).toBe(SPELLS.fireball.minKill);
    expect(fireballKill(2, defaultModifiers())).toBe(2);
  });

  it('only targets enemy nodes', () => {
    const world = spellWorld();
    expect(validate(world, cast('fireball', 'P'))).toBe('invalidTarget');
    expect(validate(world, cast('fireball', 'N'))).toBe('invalidTarget');
    expect(validate(world, cast('fireball', 'E'))).toBeNull();
  });

  it('kill share bonus from upgrades', () => {
    const mods = defaultModifiers();
    mods.spells.fireball.killShareBonus = 0.1;
    expect(fireballKill(100, mods)).toBeCloseTo(50);
  });
});

describe('reinforcement', () => {
  it('adds troops to an own node, even above capacity', () => {
    const world = spellWorld({ P: { troops: 20 } });
    step(world, [cast('reinforcement', 'P')]);
    expect(world.nodes.P!.troops).toBe(20 + SPELLS.reinforcement.troops);
  });

  it('only targets own nodes', () => {
    const world = spellWorld();
    expect(validate(world, cast('reinforcement', 'E'))).toBe('invalidTarget');
    expect(validate(world, cast('reinforcement', 'N'))).toBe('invalidTarget');
  });

  it('extra troops from upgrades', () => {
    const world = spellWorld({ P: { troops: 0 } });
    world.sides.player.modifiers.spells.reinforcement.extraTroops = 3;
    step(world, [cast('reinforcement', 'P')]);
    expect(world.nodes.P!.troops).toBe(SPELLS.reinforcement.troops + 3);
  });
});

describe('cost, cooldown, unlock', () => {
  it('rejects locked spells', () => {
    const world = freezeEconomy(lineWorld());
    world.sides.player.points = 1000;
    expect(validate(world, cast('fireball', 'E'))).toBe('spellLocked');
  });

  it('rejects when points are short', () => {
    const world = spellWorld({}, SPELLS.fireball.cost - 1);
    expect(validate(world, cast('fireball', 'E'))).toBe('notEnoughPoints');
  });

  it('cooldown blocks recasting for exactly cooldownSec', () => {
    const world = spellWorld({ E: { troops: 1000 } });
    step(world, [cast('fireball', 'E')]); // tick 1: cast, cooldown starts
    const cooldownTicks = SPELLS.fireball.cooldownSec * 10;
    run(world, cooldownTicks - 2);
    expect(validate(world, cast('fireball', 'E'))).toBe('cooldown');
    run(world, 1);
    expect(validate(world, cast('fireball', 'E'))).toBeNull();
  });

  it('cooldown reduction from upgrades', () => {
    const world = spellWorld({ P: { troops: 0 } });
    world.sides.player.modifiers.spells.reinforcement.cooldownReductionSec = 5;
    step(world, [cast('reinforcement', 'P')]);
    expect(world.sides.player.spellCooldowns.reinforcement).toBe((SPELLS.reinforcement.cooldownSec - 5) * 1000 - 100);
  });

  it('cooldowns are per side and per spell', () => {
    const world = spellWorld({ E: { troops: 100 } });
    step(world, [cast('fireball', 'E')]);
    expect(validate(world, cast('reinforcement', 'P'))).toBeNull();
    expect(world.sides.enemy.spellCooldowns.fireball).toBe(0);
  });
});

describe('shield', () => {
  const durationTicks = (SPELLS.shield.durationSec * 1000) / TICK_MS;

  it('targets only own nodes and costs points', () => {
    const world = spellWorld();
    expect(validate(world, cast('shield', 'E'))).toBe('invalidTarget');
    expect(validate(world, cast('shield', 'N'))).toBe('invalidTarget');
    step(world, [cast('shield', 'P')]);
    expect(world.sides.player.points).toBeCloseTo(1000 - SPELLS.shield.cost + TICK_POINTS, 9);
    expect(world.nodes.P!.shieldTicks).toBe(durationTicks - 1);
  });

  it('every hostile unit breaks on the shield: no capture, no losses, the node is not attacked', () => {
    const world = spellWorld({ P: { troops: 3 }, N: { owner: 'enemy', troops: 0 }, E: { troops: 40 } });
    step(world, [cast('shield', 'P')]);
    for (let i = 0; i < 5; i++) placeUnit(world, 'enemy', ['N', 'P'], 0.999);
    const events: TickEvent[] = step(world);
    const arrived = events.filter((e) => e.type === 'arrived');
    expect(arrived).toHaveLength(5);
    expect(arrived.every((e) => e.type === 'arrived' && e.outcome === 'shielded')).toBe(true);
    expect(world.nodes.P).toMatchObject({ owner: 'player', troops: 3, attackedUntilMs: 0 });
    expect(world.units).toHaveLength(0);
  });

  it('wears off after its duration; then the node can be attacked again', () => {
    const world = spellWorld({ P: { troops: 3 } });
    step(world, [cast('shield', 'P')]);
    run(world, durationTicks - 1);
    expect(world.nodes.P!.shieldTicks).toBe(0);
    for (let i = 0; i < 4; i++) placeUnit(world, 'enemy', ['N', 'P'], 0.999);
    step(world);
    expect(world.nodes.P!.owner).toBe('enemy');
  });

  it('own units still reinforce a shielded node', () => {
    const world = spellWorld({ P: { troops: 3 } });
    step(world, [cast('shield', 'P')]);
    for (let i = 0; i < 5; i++) placeUnit(world, 'player', ['N', 'P'], 0.999);
    step(world);
    expect(world.nodes.P!.troops).toBe(8);
  });

  it('fireball cannot hit a shielded node', () => {
    const world = spellWorld();
    world.nodes.E!.shieldTicks = 10;
    expect(validate(world, cast('fireball', 'E'))).toBe('invalidTarget');
  });

  it('duration grows with upgrades', () => {
    const mods = defaultModifiers();
    mods.spells.shield.extraDurationSec = 2;
    expect(shieldTicks(mods)).toBe(((SPELLS.shield.durationSec + 2) * 1000) / TICK_MS);
  });
});
