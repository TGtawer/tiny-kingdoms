import type { OutcomeReason } from '../core/sim/victory';

export type EntrySource = 'menu' | 'map' | 'next' | 'retry' | 'restart';
export type ResultAction = 'next' | 'retry' | 'map' | 'upgrades';
export type EntryScreen = 'menu' | 'map' | 'upgrades';

type BattleGoal = 'battle_start' | 'first_army_sent' | 'tutorial_complete' | 'battle_result' | 'battle_exit' | 'result_action';
export type Goal = 'game_ready' | BattleGoal;
export type GoalParams = Record<string, string | number | boolean>;
type SendGoal = (goal: BattleGoal, params: GoalParams) => void;
type Outcome = 'win' | 'loss';

export interface BattleEntry {
  levelId: string;
  source: EntrySource;
  tutorialActive: boolean;
  levelCompletedBefore: boolean;
}

/** Tracks one playable attempt, independent of Phaser and the analytics provider. */
export class BattleAttempt {
  private readonly startedAt: number;
  private eventIndex = 0;
  private sentArmy = false;
  private tutorialActive: boolean;
  private end: Outcome | 'exit' | null = null;
  private choseResultAction = false;

  constructor(
    private readonly id: string,
    private readonly entry: BattleEntry,
    private readonly send: SendGoal,
    private readonly now: () => number,
  ) {
    this.startedAt = now();
    this.tutorialActive = entry.tutorialActive;
    this.emit('battle_start', {
      entry_source: entry.source,
      tutorial_active: entry.tutorialActive,
      level_completed_before: entry.levelCompletedBefore,
    });
  }

  private emit(goal: BattleGoal, params: GoalParams): void {
    this.send(goal, { ...params, attempt_id: this.id, level_id: this.entry.levelId, attempt_event_index: ++this.eventIndex });
  }

  private elapsed(): number {
    return Math.max(0, Math.round(this.now() - this.startedAt));
  }

  firstArmySent(): void {
    if (this.end || this.sentArmy) return;
    this.sentArmy = true;
    this.emit('first_army_sent', { elapsed_ms: this.elapsed() });
  }

  tutorialComplete(): void {
    if (this.end || !this.tutorialActive) return;
    this.tutorialActive = false;
    this.emit('tutorial_complete', { elapsed_ms: this.elapsed() });
  }

  result(outcome: Outcome, reason: OutcomeReason, stars: number, gameplayMs: number): void {
    if (this.end) return;
    this.end = outcome;
    this.emit('battle_result', { outcome, outcome_reason: reason, stars, gameplay_ms: gameplayMs, elapsed_ms: this.elapsed() });
  }

  exit(action: 'map' | 'restart', tutorialStep?: number): void {
    if (this.end) return;
    this.end = 'exit';
    this.emit('battle_exit', {
      exit_action: action,
      tutorial_active: this.tutorialActive,
      ...(this.tutorialActive && tutorialStep !== undefined ? { tutorial_step: tutorialStep } : {}),
      elapsed_ms: this.elapsed(),
    });
  }

  resultAction(action: ResultAction): void {
    if (!this.end || this.end === 'exit' || this.choseResultAction) return;
    this.choseResultAction = true;
    this.emit('result_action', { outcome: this.end, action });
  }
}
