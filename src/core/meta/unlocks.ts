import { FEATURE_UNLOCKS } from '../../config/balance';
import type { Progress } from './Progress';

/**
 * What the player can use, so nothing appears before it is taught (TUTORIAL.md T-3). Buildings are not here: they
 * stand on the map and are only captured (GDD 3.4). Spells are not here either: an unlocked spell works in every
 * battle (spellbook.ts). The Upgrades screen opens after a win.
 */

/** The Upgrades screen opens after the first win on FEATURE_UNLOCKS.upgrades.afterWin. */
export function isUpgradesOpen(progress: Progress): boolean {
  return progress.completed.includes(FEATURE_UNLOCKS.upgrades.afterWin);
}
