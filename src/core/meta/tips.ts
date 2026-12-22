import type { Progress } from './Progress';
import { isUpgradesOpen } from './unlocks';
import { bonusCost, OFFERED_BONUS_IDS } from './upgrades';

/** i18n key suffix of the tip (`tip.<id>`); 'upgrades' also offers the Upgrades button. */
export type DefeatTip = 'upgrades';

/** Whether any permanent bonus can be bought with the crystals the player has. */
export function canBuyUpgrade(progress: Progress): boolean {
  return OFFERED_BONUS_IDS.some((id) => {
    const cost = bonusCost(progress.bonuses[id]);
    return cost !== null && progress.crystals >= cost;
  });
}

/**
 * The defeat screen tip (GDD 4.2): the Upgrades screen when it is open and the crystals buy a bonus; null otherwise.
 * Nothing is built in battle any more, so there are no building tips.
 */
export function defeatTip(progress: Progress): DefeatTip | null {
  return isUpgradesOpen(progress) && canBuyUpgrade(progress) ? 'upgrades' : null;
}
