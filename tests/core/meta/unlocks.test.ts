import { describe, expect, it } from 'vitest';
import { defaultProgress, type Progress } from '../../../src/core/meta/Progress';
import { isUpgradesOpen } from '../../../src/core/meta/unlocks';
import { playerSetupFrom } from '../../../src/core/meta/upgrades';

const id = (n: number): string => `c01_l${String(n).padStart(2, '0')}`;
/** Fresh save with levels 1..n won. */
const wonUpTo = (n: number): Progress => {
  const p = defaultProgress();
  p.completed = Array.from({ length: n }, (_, i) => id(i + 1));
  return p;
};

describe('Upgrades screen', () => {
  it('opens after the first win on level 6', () => {
    expect(isUpgradesOpen(wonUpTo(5))).toBe(false);
    expect(isUpgradesOpen(wonUpTo(6))).toBe(true);
  });
});

describe('spells', () => {
  it('an unlocked spell goes into every battle, early levels included', () => {
    const p = wonUpTo(6);
    p.unlockedSpells = ['reinforcement'];
    p.activeSpell = 'reinforcement';
    // The battle setup does not depend on the level: replaying level 1 has the spell too.
    expect(playerSetupFrom(p).unlockedSpells).toEqual(['reinforcement']);
  });
});
