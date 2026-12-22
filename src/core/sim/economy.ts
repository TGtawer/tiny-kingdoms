import { BUILDINGS, NODES, SPECIAL_NODES, SPELL_POINTS, STREAM } from '../../config/balance';
import { isAttacked, SIDES, type NodeState, type Side, type SideModifiers, type World } from './World';

/** Max troops a node produces up to (base + barracks). */
export function nodeCapacity(node: NodeState): number {
  // Bandit camps produce like a small node.
  const base = NODES[node.kind === 'bandits' ? 'small' : node.size].capacity;
  return node.building?.type === 'barracks' ? base + BUILDINGS.barracks.extraCapacity : base;
}

/** Troops per second. Neutral nodes do not produce; bandit camps do (as a small node). */
export function troopRate(node: NodeState, modifiers: SideModifiers): number {
  if (node.owner === 'neutral') return node.kind === 'bandits' ? NODES.small.troopsPerSec : 0;
  let rate = NODES[node.size].troopsPerSec;
  if (node.building?.type === 'barracks') rate *= BUILDINGS.barracks.productionMult;
  return rate * modifiers.troopProductionMult;
}

/** Spell points per second of a side (GDD 3.7): a flat rate, faster with every altar it holds. */
export function sidePointsRate(world: World, side: Side): number {
  let altars = 0;
  for (const node of Object.values(world.nodes)) {
    if (node.owner === side && node.kind === 'altar') altars++;
  }
  return SPELL_POINTS.perSec * (1 + altars * (SPECIAL_NODES.altar.pointsMult - 1));
}

/**
 * Whether the node's troop production is stopped (GDD 3.3, 3.6): while it is attacked, and — only with the
 * STREAM.pauseSourceProduction balance lever — while it releases a stream.
 */
export function productionPaused(world: World, node: NodeState): boolean {
  return isAttacked(world, node) || (STREAM.pauseSourceProduction && node.streams > 0);
}

/** Produces troops (stopping at capacity, never reducing an overfilled node, not while paused) and spell points. */
export function produce(world: World, dtSec: number): void {
  for (const node of Object.values(world.nodes)) {
    if (node.owner === 'neutral') {
      // Bandit camps grow their garrison; other neutrals don't produce.
      if (node.kind === 'bandits' && node.troops < nodeCapacity(node) && !productionPaused(world, node)) {
        node.troops = Math.min(nodeCapacity(node), node.troops + NODES.small.troopsPerSec * dtSec);
      }
      continue;
    }
    const capacity = nodeCapacity(node);
    if (node.troops < capacity && !productionPaused(world, node)) {
      node.troops = Math.min(capacity, node.troops + troopRate(node, world.sides[node.owner].modifiers) * dtSec);
    }
  }
  // Every side earns points, even with no nodes left (only the player has spells, GDD 3.8).
  for (const side of SIDES) world.sides[side].points += sidePointsRate(world, side) * dtSec;
}
