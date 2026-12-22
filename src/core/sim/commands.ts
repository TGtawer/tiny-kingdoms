import { ARMY, type SpellId } from '../../config/balance';
import { armyPath } from './pathfinding';
import { fireballKill, reinforcementTroops, shieldTicks, spellCooldownMs, spellCost } from './spells';
import { markAttacked } from './combat';
import { startStream } from './stream';
import { visibleTroops } from './troops';
import { isAttacked, isRival, type Side, type StreamState, type World } from './World';

export { visibleTroops };

/**
 * How many troops an order takes (GDD 3.5): `swipe` sends all but one (the only player gesture);
 * `pull` sends 50% and is used only by the AI to move troops up from the rear.
 */
export type SendMode = 'swipe' | 'pull';

export interface SendArmy {
  type: 'send';
  side: Side;
  from: string;
  to: string;
  /** Defaults to 'swipe'. */
  mode?: SendMode;
}

export interface CastSpell {
  type: 'cast';
  side: Side;
  spell: SpellId;
  nodeId: string;
}

/** Multi-node sends are expressed as several SendArmy commands. Nobody builds (GDD 3.4): buildings come with the level. */
export type Command = SendArmy | CastSpell;

export type RejectReason =
  | 'gameOver'
  | 'unknownNode'
  | 'notOwner'
  | 'sameNode'
  | 'notEnoughTroops'
  | 'underAttack'
  | 'noPath'
  | 'notEnoughPoints'
  | 'spellLocked'
  | 'cooldown'
  | 'invalidTarget';

/**
 * Troops an order takes from a node: all but one (swipe) or 50% (AI pull) of the visible troops, rounded down,
 * at least minSend; 0 if the node cannot send. At least one troop always stays behind.
 */
export function sendAmount(troops: number, mode: SendMode = 'swipe'): number {
  return shareOf(troops, ARMY.sendShare[mode]);
}

/** `share` of the visible troops by the rules of an order (rounded down, at least minSend, one stays behind). */
export function shareOf(troops: number, share: number): number {
  const visible = visibleTroops(troops);
  if (visible < ARMY.minTroopsToSend) return 0;
  return Math.min(visible - 1, Math.max(ARMY.minSend, Math.floor(visible * share)));
}

/** Returns why the command is invalid, or null if it can be applied. */
export function validate(world: World, cmd: Command): RejectReason | null {
  if (world.winner) return 'gameOver';
  const side = world.sides[cmd.side];

  switch (cmd.type) {
    case 'send': {
      const from = world.nodes[cmd.from];
      if (!from || !world.nodes[cmd.to]) return 'unknownNode';
      if (from.owner !== cmd.side) return 'notOwner';
      if (cmd.from === cmd.to) return 'sameNode';
      // GDD 3.5, 3.6: no sending out of a node that is being attacked.
      if (isAttacked(world, from)) return 'underAttack';
      if (sendAmount(from.troops, cmd.mode) === 0) return 'notEnoughTroops';
      if (!armyPath(world, cmd.side, cmd.from, cmd.to)) return 'noPath';
      return null;
    }
    case 'cast': {
      const node = world.nodes[cmd.nodeId];
      if (!node) return 'unknownNode';
      if (!side.unlockedSpells.includes(cmd.spell)) return 'spellLocked';
      if (side.spellCooldowns[cmd.spell] > 0) return 'cooldown';
      // Fireball hits a rival's node (not through a shield); reinforcement and shield target an own node.
      // TODO(design): can fireball target neutral nodes? GDD says "enemy node", so not for now.
      const valid = cmd.spell === 'fireball' ? isRival(cmd.side, node.owner) && node.shieldTicks <= 0 : node.owner === cmd.side;
      if (!valid) return 'invalidTarget';
      if (side.points < spellCost(cmd.spell)) return 'notEnoughPoints';
      return null;
    }
  }
}

/**
 * Applies a command that already passed `validate`. Returns the created stream for sends: all but one (or 50% for the AI
 * pull) of the garrison now, leaving one by one (GDD 3.6); a node's unfinished stream is replaced.
 */
export function apply(world: World, cmd: Command): StreamState | null {
  const side = world.sides[cmd.side];

  switch (cmd.type) {
    case 'send': {
      const from = world.nodes[cmd.from]!;
      // The count is fixed now; troops leave the garrison as the units go.
      const count = sendAmount(from.troops, cmd.mode);
      return startStream(world, cmd.side, cmd.from, armyPath(world, cmd.side, cmd.from, cmd.to)!, count);
    }
    case 'cast': {
      const node = world.nodes[cmd.nodeId]!;
      side.points -= spellCost(cmd.spell);
      side.spellCooldowns[cmd.spell] = spellCooldownMs(cmd.spell, side.modifiers);
      if (cmd.spell === 'fireball') {
        node.troops -= fireballKill(node.troops, side.modifiers);
        // Damage to the garrison is an attack (GDD 3.6, 3.8): the node's streams stop, its production waits.
        markAttacked(world, node);
      } else if (cmd.spell === 'reinforcement') {
        node.troops += reinforcementTroops(side.modifiers);
      } else {
        // Casting again on a shielded node restarts the timer.
        node.shieldTicks = shieldTicks(side.modifiers);
      }
      return null;
    }
  }
}
