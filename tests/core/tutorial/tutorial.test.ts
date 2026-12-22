import { describe, expect, it } from 'vitest';
import { SLOW_MO, SPELLS, TUTORIAL } from '../../../src/config/balance';
import { battleSpeed, runClock } from '../../../src/core/sim/clock';
import { defaultProgress } from '../../../src/core/meta/Progress';
import {
  advanceTutorial,
  currentStep,
  shouldRunTutorial,
  startTutorial,
  isTutorialSlow,
  validateTutorial,
  type StepCondition,
  type TutorialScript,
} from '../../../src/core/tutorial/tutorial';
import { step } from '../../../src/core/sim/tick';
import { hasKey } from '../../../src/i18n/i18n';
import { ALL_LEVELS, DEV_LEVELS, TUTORIALS } from '../../../src/levels';
import { freezeEconomy, lineWorld, run } from '../helpers';

const script = (...until: StepCondition[]): TutorialScript => ({ steps: until.map((u) => ({ hint: 'tut.send', until: u })) });

describe('tutorial steps', () => {
  it('send: advances when the player sends an army', () => {
    const world = freezeEconomy(lineWorld());
    const t = startTutorial(script({ type: 'send' }, { type: 'time', sec: 1 }), world.tick);
    expect(advanceTutorial(t, world, step(world))).toBe(false);
    // Enemy sends don't count.
    expect(advanceTutorial(t, world, step(world, [{ type: 'send', side: 'enemy', from: 'E', to: 'N' }]))).toBe(false);
    expect(advanceTutorial(t, world, step(world, [{ type: 'send', side: 'player', from: 'P', to: 'N' }]))).toBe(true);
    expect(t.index).toBe(1);
  });

  it('capture: only player captures (of the given node)', () => {
    const world = freezeEconomy(lineWorld({ P: { troops: 40 } }));
    const t = startTutorial(script({ type: 'capture', node: 'N' }), world.tick);
    let done = advanceTutorial(t, world, step(world, [{ type: 'send', side: 'player', from: 'P', to: 'N' }]));
    for (let i = 0; i < 60 && !done; i++) done = advanceTutorial(t, world, step(world));
    expect(done).toBe(true);
    expect(world.nodes.N!.owner).toBe('player');
    expect(currentStep(t)).toBeNull();
  });

  it('spellReady: waits until the first spell has its points and no cooldown', () => {
    const world = lineWorld({}, {}, { player: { unlockedSpells: ['reinforcement'] } });
    const t = startTutorial(script({ type: 'spellReady' }), world.tick);
    expect(advanceTutorial(t, world, step(world))).toBe(false);
    world.sides.player.points = SPELLS.reinforcement.cost;
    world.sides.player.spellCooldowns.reinforcement = 1000;
    expect(advanceTutorial(t, world, [])).toBe(false);
    world.sides.player.spellCooldowns.reinforcement = 0;
    expect(advanceTutorial(t, world, [])).toBe(true);
  });

  it('spellReady: never without a spell', () => {
    const world = lineWorld();
    world.sides.player.points = 1000;
    expect(advanceTutorial(startTutorial(script({ type: 'spellReady' }), world.tick), world, [])).toBe(false);
  });

  it('time: counts from the start of the step', () => {
    const world = lineWorld();
    const t = startTutorial(script({ type: 'time', sec: 2 }), world.tick);
    run(world, 19);
    expect(advanceTutorial(t, world, [])).toBe(false);
    run(world, 1);
    expect(advanceTutorial(t, world, [])).toBe(true);
  });


  it('send minSources: one swipe through at least two own nodes', () => {
    const world = freezeEconomy(lineWorld({ N: { owner: 'player', troops: 10 }, E: { troops: 1 } }));
    const t = startTutorial(script({ type: 'send', minSources: 2 }), world.tick);
    expect(advanceTutorial(t, world, step(world, [{ type: 'send', side: 'player', from: 'P', to: 'E' }]))).toBe(false);
    // Two sources but two different targets is not one swipe.
    expect(
      advanceTutorial(t, world, step(world, [
        { type: 'send', side: 'player', from: 'P', to: 'N' },
        { type: 'send', side: 'player', from: 'N', to: 'E' },
      ])),
    ).toBe(false);
    world.nodes.P!.troops = 20;
    world.nodes.N!.troops = 20;
    expect(
      advanceTutorial(t, world, step(world, [
        { type: 'send', side: 'player', from: 'P', to: 'E' },
        { type: 'send', side: 'player', from: 'N', to: 'E' },
      ])),
    ).toBe(true);
  });

  it('spellSelect (UI) and cast', () => {
    const world = freezeEconomy(lineWorld());
    world.sides.player.points = 200;
    world.sides.player.unlockedSpells = ['reinforcement'];
    const t = startTutorial(script({ type: 'spellSelect' }, { type: 'cast', spell: 'reinforcement' }), world.tick);
    expect(advanceTutorial(t, world, [])).toBe(false);
    expect(advanceTutorial(t, world, [], [{ type: 'spellSelect', spell: 'reinforcement' }])).toBe(true);
    expect(advanceTutorial(t, world, step(world))).toBe(false);
    expect(advanceTutorial(t, world, step(world, [{ type: 'cast', side: 'player', spell: 'reinforcement', nodeId: 'P' }]))).toBe(true);
  });

  it('any: done when one of the conditions is', () => {
    const world = freezeEconomy(lineWorld());
    const t = startTutorial(script({ type: 'any', of: [{ type: 'capture', node: 'E' }, { type: 'send' }] }), world.tick);
    expect(advanceTutorial(t, world, step(world))).toBe(false);
    expect(advanceTutorial(t, world, step(world, [{ type: 'send', side: 'player', from: 'P', to: 'N' }]))).toBe(true);
  });

  it('a step without text still waits for its condition', () => {
    const world = freezeEconomy(lineWorld());
    const t = startTutorial({ steps: [{ until: { type: 'send' } }, { hint: 'tut.goal', until: { type: 'time', sec: 1 } }] }, world.tick);
    expect(currentStep(t)?.hint).toBeUndefined();
    expect(advanceTutorial(t, world, step(world))).toBe(false);
    expect(advanceTutorial(t, world, step(world, [{ type: 'send', side: 'player', from: 'P', to: 'N' }]))).toBe(true);
    expect(currentStep(t)?.hint).toBe('tut.goal');
  });

  it('validateTutorial reports unknown nodes and texts', () => {
    const level = ALL_LEVELS[0]!;
    const bad: TutorialScript = {
      steps: [{ hint: 'tut.nope', finger: { kind: 'drag', from: 'player', to: 'ghost' }, until: { type: 'send' } }],
    };
    const errors = validateTutorial(bad, level, hasKey);
    expect(errors.some((e) => e.includes('ghost'))).toBe(true);
    expect(errors.some((e) => e.includes('tut.nope'))).toBe(true);
  });
});

describe('slow-down (TUTORIAL.md T-4)', () => {
  const slowScript: TutorialScript = {
    steps: [
      { hint: 'tut.goal', until: { type: 'send' }, slow: true },
      { hint: 'tut.goal', until: { type: 'time', sec: 1 } },
    ],
  };

  it('a slow step slows the battle down; the next step does not', () => {
    const world = freezeEconomy(lineWorld());
    const t = startTutorial(slowScript, world.tick);
    expect(isTutorialSlow(t)).toBe(true);
    advanceTutorial(t, world, step(world, [{ type: 'send', side: 'player', from: 'P', to: 'N' }]));
    expect(isTutorialSlow(t)).toBe(false);
    expect(isTutorialSlow(null)).toBe(false);
  });

  it('while slowed the battle runs at SLOW_MO.speed (85% slower), the speed-up ignored', () => {
    expect(SLOW_MO.speed).toBe(0.15);
    expect(battleSpeed(1, true)).toBe(SLOW_MO.speed);
    expect(battleSpeed(2, true)).toBe(SLOW_MO.speed);
    expect(battleSpeed(2, false)).toBe(2);
  });

  it('a hit-stop slows the battle further; the slowest speed wins (docs/FX.md FX-8)', () => {
    expect(battleSpeed(1, false, 0.2)).toBe(0.2);
    expect(battleSpeed(2, false, 0.2)).toBe(0.2);
    expect(battleSpeed(1, true, 0.2)).toBe(SLOW_MO.speed);
    expect(battleSpeed(2, false, null)).toBe(2);
  });

  it('fewer ticks per frame while slow', () => {
    const count = (speed: number): number => {
      let ticks = 0;
      let acc = 0;
      for (let frame = 0; frame < 60; frame++) acc = runClock(acc, 1000 / 60, () => speed, () => ++ticks > 0);
      return ticks;
    };
    expect(count(1)).toBe(10);
    expect(count(0.2)).toBe(2);
    expect(count(SLOW_MO.speed)).toBe(1);
  });

  it('the speed is re-read every tick: finishing the step mid-frame speeds the rest of the frame up', () => {
    let speed: number = 0.2;
    let ticks = 0;
    // One tick needs 500 ms of real time at 0.2; after it the step is done and the rest runs at ×1.
    const acc = runClock(0, 1000, () => speed, () => {
      ticks++;
      speed = 1;
      return true;
    });
    expect(ticks).toBe(1 + 5);
    expect(acc).toBeCloseTo(0, 6);
  });

  it('validateTutorial: a time step cannot be slow and lasts at most TUTORIAL.infoStepMaxSec', () => {
    const level = ALL_LEVELS[0]!;
    const errors = validateTutorial(
      { steps: [{ hint: 'tut.goal', until: { type: 'time', sec: TUTORIAL.infoStepMaxSec + 1 }, slow: true }] },
      level,
      hasKey,
    );
    expect(errors.some((e) => e.includes('cannot be slow'))).toBe(true);
    expect(errors.some((e) => e.includes('longer than'))).toBe(true);
  });
});

describe('first playthrough only', () => {
  it('runs the tutorial only while the level is not won yet', () => {
    const level = ALL_LEVELS[0]!;
    const script = TUTORIALS[level.tutorial!];
    const progress = defaultProgress();
    expect(shouldRunTutorial(level, progress, script)).toBe(true);
    progress.completed.push(level.id);
    expect(shouldRunTutorial(level, progress, script)).toBe(false);
    expect(shouldRunTutorial({ ...level, tutorial: undefined }, defaultProgress(), script)).toBe(false);
  });

  it('the spell lesson (level 7) runs only with reinforcement as the active spell', () => {
    const level = ALL_LEVELS[6]!;
    const script = TUTORIALS[level.tutorial!];
    const progress = defaultProgress();
    expect(shouldRunTutorial(level, progress, script)).toBe(false);
    progress.unlockedSpells = ['reinforcement', 'fireball'];
    progress.activeSpell = 'fireball';
    expect(shouldRunTutorial(level, progress, script)).toBe(false);
    progress.activeSpell = 'reinforcement';
    expect(shouldRunTutorial(level, progress, script)).toBe(true);
  });
});

describe('chapter tutorials', () => {
  it('every tutorial referenced by a level exists and matches it', () => {
    for (const level of [...ALL_LEVELS, ...DEV_LEVELS].filter((l) => l.tutorial)) {
      const tutorial = TUTORIALS[level.tutorial!];
      expect(tutorial, level.id).toBeDefined();
      expect(validateTutorial(tutorial!, level, hasKey)).toEqual([]);
    }
  });
});
