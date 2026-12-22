// Shared tuning for the prototype, used by the game (see docs/BALANCE.md).

export type NodeSize = 'small' | 'medium' | 'large';
/** Buildings stand on the map from the level and are only captured: nobody builds or upgrades them (GDD 3.4). */
export type BuildingType = 'barracks' | 'tower';
export const BUILDING_TYPES: readonly BuildingType[] = ['barracks', 'tower'];
export type SpellId = 'fireball' | 'reinforcement' | 'shield';
/** Special node kinds (GDD 3.12); 'normal' is the default. */
export type NodeKind = 'normal' | 'fortress' | 'altar' | 'portal' | 'bandits';
export const NODE_KINDS: readonly NodeKind[] = ['normal', 'fortress', 'altar', 'portal', 'bandits'];
export const SPELL_IDS: readonly SpellId[] = ['fireball', 'reinforcement', 'shield'];

/**
 * GDD 3.8, TUTORIAL.md T-3: spells are given by the story in a fixed order, not chosen.
 * `tour`: claimed in the Upgrades tour after the first win on that level; `afterWin`: the first win on that level.
 * TODO(design): chapter 2 does not exist yet, so the shield is not reachable.
 */
export const SPELL_UNLOCKS: Record<SpellId, { tour: string } | { afterWin: string }> = {
  reinforcement: { tour: 'c01_l06' },
  fireball: { afterWin: 'c01_l10' },
  shield: { afterWin: 'c02_l10' },
};

/** When screens open (TUTORIAL.md T-3): the Upgrades screen after the first win on that level. */
export const FEATURE_UNLOCKS = {
  upgrades: { afterWin: 'c01_l06' },
} as const;

/** Simulation fixed timestep. */
export const TICK_MS = 100;

export const NODES: Record<NodeSize, { capacity: number; troopsPerSec: number }> = {
  // Troop numbers halved for stream armies (BALANCE.md, stage 9).
  // Capacity and production ×1.3, PLAYTEST-2 (was 10 / 18 / 25 and 0.25 / 0.4 / 0.6).
  small: { capacity: 13, troopsPerSec: 0.325 },
  medium: { capacity: 23, troopsPerSec: 0.52 },
  large: { capacity: 33, troopsPerSec: 0.78 },
};

/**
 * Spell points (GDD 3.7): there is no gold. Points come with battle time and for neutral captures; a cast spends the
 * spell's `cost` of them, and the spell also has its cooldown. A battle starts with `start` points.
 */
export const SPELL_POINTS = {
  perSec: 1,
  /** For capturing a neutral node, given at once to any side. Nodes taken from another side give nothing. */
  neutralCapture: 10,
  start: 0,
} as const;

/**
 * Buildings (GDD 3.4): one level each, with the numbers of the former level 2. They stand on the map from the level
 * and pass intact to whoever captures the node.
 */
export const BUILDINGS = {
  barracks: {
    productionMult: 2.0,
    extraCapacity: 20,
  },
  tower: {
    /**
     * Shots per second; one shot kills one hostile unit in the tower's zone (docs/TOWER.md). At most one shot is held
     * in reserve, so the first unit to enter the zone always dies and then no more than this many per second.
     */
    shotsPerSec: 2,
    /**
     * The zone: the stretch of every road of the node, field widths from the node center, the same for all levels
     * and every road whatever its length. The mean road of chapter 1 is 0.323 between centers (median 0.305, from
     * 0.30 to 0.47), so the zone is 40% of a mean road. Every road is at least LEVEL_LIMITS.minRoadLength (0.30), so
     * the zones of two towers at both ends never meet: at least 0.04 between them.
     */
    zone: 0.13,
  },
} as const;

export const ARMY = {
  /** Field widths per second. */
  speed: 0.12,
  /**
   * Share of node troops sent per order (rounded down, GDD 3.5): a swipe sends all the troops but one (100%, was
   * 75%), for the player and the AI alike; `pull` (50%) is the AI's internal mode for moving troops up from the rear.
   */
  sendShare: { swipe: 1, pull: 0.5 },
  minSend: 1,
  /** A node with this many troops or fewer cannot send. */
  minTroopsToSend: 2,
} as const;

/** Stream armies (GDD 3.6, BALANCE.md «Армии и поток»): sent troops leave the node one by one. */
export const STREAM = {
  /** Units released per second. Spacing in the column = ARMY.speed / releasePerSec. */
  releasePerSec: 5,
  /** Column width (reserved for future upgrades; always 1 for now). */
  width: 1,
  /** A node counts as attacked until this long after the last hostile unit reached it, ms. */
  attackWindowMs: 1000,
  /** Balance lever only: stop the source's production while it releases a stream (decided: off). */
  pauseSourceProduction: false,
  /** Units of different sides closer than this touch and destroy each other, field widths. */
  contactDist: 0.01,
  /**
   * Distance from a node center where units appear and arrive, field widths, by node size: a bit less than the
   * drawn radius (NODE_RADIUS in game.ts: 0.048 / 0.059 / 0.073), so a unit appears still under the circle.
   * ×0.87 with the nodes, PLAYTEST-2 (was 0.04 / 0.05 / 0.062).
   */
  edgeDist: { small: 0.035, medium: 0.044, large: 0.054 } as Record<NodeSize, number>,
} as const;

/** Enemy leaders (GDD 3.10, CONTENT.md C-2). */
export type LeaderId = 'king' | 'baron' | 'dwarf' | 'witch';
export const LEADER_IDS: readonly LeaderId[] = ['king', 'baron', 'dwarf', 'witch'];


export interface LeaderPreset {
  /** Used when the level does not set them. */
  aggression: number;
  thinkMs: number;
  /** Added to the attack margin against opponent nodes (big advantage needed). */
  opponentMarginExtra: number;
  /** After being attacked, the extra margin is dropped for this long (counter-attacks), ms. */
  retaliateMs: number;
  /** No attacks before this battle time (defense still works), ms. */
  attackAfterMs: number;
  /** Target value multiplier bonus for opponent nodes that recently lost troops. */
  weakenedBonus: number;
}

/** Starting presets; level fields (aggression, aiThinkMs) override them. */
export const LEADERS: Record<LeaderId, LeaderPreset> = {
  // Defender: attacks only in response or with a big advantage.
  king: { aggression: 0.35, thinkMs: 1800, opponentMarginExtra: 0.8, retaliateMs: 20000, attackAfterMs: 0, weakenedBonus: 0 },
  // Aggressor: attacks early and often.
  baron: { aggression: 0.9, thinkMs: 1100, opponentMarginExtra: -0.05, retaliateMs: 0, attackAfterMs: 0, weakenedBonus: 0 },
  // Slow starter: attacks late with a big army.
  dwarf: { aggression: 0.6, thinkMs: 1600, opponentMarginExtra: 0.3, retaliateMs: 0, attackAfterMs: 50000, weakenedBonus: 0 },
  // Opportunist: hits player nodes that just sent their troops away.
  witch: { aggression: 0.65, thinkMs: 1200, opponentMarginExtra: 0, retaliateMs: 0, attackAfterMs: 0, weakenedBonus: 3 },
};

/** Special nodes (GDD 3.12, CONTENT.md C-1). Starting values, tuned in playtests. */
export const SPECIAL_NODES = {
  /** Each defender withstands this many attackers (after the tower shots). */
  fortress: { defenseMult: 2 },
  /** While its owner holds it, the owner's spell points come faster: rate × (1 + altars × (pointsMult − 1)). */
  altar: { pointsMult: 2 },
  /** Travel time through a portal pair, ms (no clashes inside). */
  portal: { delayMs: 1000 },
  /** Bandit camp: produces like a small node and raids the nearest non-neutral neighbour. */
  bandits: { raidEveryMs: 20000, raidShare: 0.75 },
} as const;

/** Boss of chapter 1 level 10 (GDD 4.1, CONTENT.md C-4.1). */
export const DRAGON = {
  everyMs: 20000,
  /** Share of the target's troops burned. */
  burnShare: 0.5,
  /** The target is shown this long before the strike. */
  warnMs: 3000,
} as const;

/**
 * Evil mage, boss of chapter 1 level 10 (TUTORIAL.md T-7): a fireball every `everyMs` at the player's biggest
 * garrison, shown `warnMs` before. Damage is the level 1 Fireball spell's.
 */
export const MAGE = {
  everyMs: 20000,
  warnMs: 3000,
  damageShare: 0.4,
  /** ×1.3, PLAYTEST-2 (was 3). */
  damageMin: 4,
} as const;

/** Boss of chapter 2 level 10 (CONTENT.md C-4.2). */
export const CITADEL = {
  waveEveryMs: 15000,
  /** Extra troops per wave, on top of the garrison. */
  /** ×1.3, PLAYTEST-2 (was 10). */
  waveSize: 13,
} as const;

/** Battle speed-up button (GDD 3.11): offered while the player owns more than `unlockShare` of all nodes. */
export const SPEED_UP = {
  unlockShare: 0.65,
  /** Simulation ticks per real tick while sped up. */
  multiplier: 2,
} as const;

/**
 * Slow-down while the player is choosing (BALANCE.md «Замедление»): a tutorial step waits for them, a swipe is being
 * drawn, or a spell waits for its target. The whole battle runs at `speed`: 85% slower.
 */
export const SLOW_MO = {
  speed: 0.15,
} as const;

/** Tutorial (TUTORIAL.md T-4, BALANCE.md «Обучение»). */
export const TUTORIAL = {
  /** Info-only steps (`until: time`) last at most this long. */
  infoStepMaxSec: 4,
} as const;

/** `cost`: spell points spent per cast (SPELL_POINTS); `cooldownSec` runs after the cast. */
export const SPELLS: Record<SpellId, { cost: number; cooldownSec: number }> & {
  fireball: { killShare: number; minKill: number };
  reinforcement: { troops: number };
  shield: { durationSec: number };
} = {
  // minKill and troops ×1.3, PLAYTEST-2 (was 3 and 5).
  fireball: { cost: 40, cooldownSec: 20, killShare: 0.4, minKill: 4 },
  reinforcement: { cost: 30, cooldownSec: 25, troops: 7 },
  /** Own node can't be attacked for durationSec: hostile units that arrive break on it. */
  shield: { cost: 30, cooldownSec: 30, durationSec: 8 },
};


/**
 * Enemy AI tuning. Difficulty per level comes from LevelData.enemy (productionMult, aiThinkMs, aggression 0..1).
 * Not in BALANCE.md yet: starting guesses, to be tuned in playtests.
 */
export const AI = {
  /** Fallbacks when the level and the leader do not specify their own values. */
  defaultThinkMs: 1500,
  defaultAggression: 0.5,
  /** Random spread of the think interval, ±share. */
  thinkJitter: 0.2,
  /** Required troops = defense × (1 + margin) + flatMargin; margin goes from max (aggression 0) to min (aggression 1). */
  attackMarginMax: 0.6,
  attackMarginMin: 0.1,
  flatMargin: 2,
  /** Attacks launched per decision: 1 at aggression 0, up to this at aggression 1. */
  maxAttacksPerThink: 2,
  /** Weight of a target node by size. */
  sizeValue: { small: 1, medium: 1.5, large: 2 },
  /**
   * Value of a building (PLAYTEST-1 F-3: a captured building changes owner intact; it was 0.4 per level, this is the
   * former level 2): added to a target's value, and own threatened nodes are defended in order of size value + this.
   */
  buildingValueBonus: 0.8,
  /**
   * A target with a building is worth this many times more, on top of buildingValueBonus: buildings stand on the map
   * and are fought over (first tried on the prototype dev_fixed_b).
   */
  buildingValueMult: 1.5,
  /** Opponent nodes are worth (1 + aggression × this) times more than neutrals. */
  opponentTargetBonus: 1,
  /** Each field unit of travel counts as this many troops of cost when scoring targets. */
  distanceCost: 12,
  /** Hostile armies arriving within this time count as a threat. */
  defendLookaheadSec: 8,
  /** Rear nodes push troops to the front once they reach this share of capacity. */
  consolidateAt: 0.85,

  /** "Recently weakened" (witch): look back this many seconds. */
  weakenedWindowSec: 6,
  /** Interval between garrison snapshots used to detect recently weakened nodes. */
  weakenedSampleMs: 1000,
  /** A node counts as weakened after losing this share of its recent maximum (and at least weakenedMinDrop troops). */
  weakenedShare: 0.4,
  /** ×1.3, PLAYTEST-2 (was 2). */
  weakenedMinDrop: 3,
  /** Extra target value of goal nodes: the node to hold (deny it) and the player's capital. */
  goalTargetValue: 3,
  /** Extra target value of the altar (the AI has no spells: it takes the altar away from the player). */
  altarValue: 2.5,
} as const;

/** Star rating of a won level (GDD 4.2). */
export const STARS = {
  max: 3,
  /** Win faster than this for the "fast" star, unless the level sets starTimeSec. Simulation seconds. */
  defaultTimeSec: 180,
} as const;

export const CRYSTALS = {
  /** Victory reward: base + perChapter * chapter. */
  base: 20,
  perChapter: 5,
  replayShare: 0.5,
  defeatShare: 0.25,
  rewardedAdMult: 2,
} as const;

export const BONUSES = {
  maxLevel: 10,
  /** Cost of level n: round(costBase * costGrowth^(n-1)). */
  costBase: 50,
  costGrowth: 1.35,
  perLevel: {
    /** ×1.3 rounds back to 1, PLAYTEST-2 (was 1). */
    startArmy: 1,
    troopProduction: 0.04,
    unitStrength: 0.03,
  },
  /**
   * Bonuses not offered in Upgrades. Unit strength: 1 unit = 1 unit with stream armies (GDD 3.6, 4.3); the level
   * stays in the save. TODO(design): what replaces it (maybe the column width).
   */
  hidden: ['unitStrength'] as readonly string[],
} as const;

export const SPELL_UPGRADES = {
  maxLevel: 5,
  /** Stars spent on level n = starCosts[n - 1] (GDD 4.3). */
  starCosts: [2, 3, 4, 5, 6],
  perLevel: {
    fireball: { damageShare: 0.05, cooldownSec: -1 },
    /** troops ×1.3, PLAYTEST-2 (was 2). */
    reinforcement: { troops: 3, cooldownSec: -1 },
    shield: { durationSec: 1, cooldownSec: -1 },
  },
} as const;
