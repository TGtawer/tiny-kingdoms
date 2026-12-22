import { describe, expect, it, vi } from 'vitest';
import { BattleAttempt, type BattleEntry } from '../../src/analytics/BattleAttempt';

const firstLevel: BattleEntry = {
  levelId: 'c01_l01',
  source: 'menu',
  tutorialActive: true,
  levelCompletedBefore: false,
};

describe('battle attempt telemetry', () => {
  it('records each milestone and the chosen result action once, in order', () => {
    const send = vi.fn();
    let time = 100;
    const attempt = new BattleAttempt('first', firstLevel, send, () => time);
    attempt.resultAction('retry');
    time = 250.4;
    attempt.firstArmySent();
    attempt.firstArmySent();
    attempt.tutorialComplete();
    attempt.tutorialComplete();
    time = 2200;
    attempt.result('win', 'conquer', 3, 1700);
    attempt.result('win', 'conquer', 3, 1700);
    attempt.exit('map');
    attempt.resultAction('next');
    attempt.resultAction('map');

    expect(send.mock.calls.map(([goal]) => goal)).toEqual([
      'battle_start', 'first_army_sent', 'tutorial_complete', 'battle_result', 'result_action',
    ]);
    expect(send.mock.calls.map(([, p]) => p.attempt_event_index)).toEqual([1, 2, 3, 4, 5]);
    expect(send.mock.calls.every(([, p]) => p.attempt_id === 'first' && p.level_id === 'c01_l01')).toBe(true);
    expect(send.mock.calls[0]?.[1]).toMatchObject({ entry_source: 'menu', tutorial_active: true, level_completed_before: false });
    expect(send.mock.calls[1]?.[1]).toMatchObject({ elapsed_ms: 150 });
    expect(send.mock.calls[3]?.[1]).toMatchObject({ outcome: 'win', stars: 3, elapsed_ms: 2100, gameplay_ms: 1700 });
    expect(send.mock.calls[4]?.[1]).toMatchObject({ outcome: 'win', action: 'next' });
  });

  it('closes the old attempt on restart and keeps the new sequence separate', () => {
    const send = vi.fn();
    const first = new BattleAttempt('first', firstLevel, send, () => 0);
    first.exit('restart', 2);
    first.result('loss', 'eliminated', 0, 1000);
    first.resultAction('retry');

    const second = new BattleAttempt('second', { ...firstLevel, source: 'restart', tutorialActive: false }, send, () => 0);
    second.tutorialComplete();
    second.exit('map', 2);

    expect(send.mock.calls.map(([goal]) => goal)).toEqual(['battle_start', 'battle_exit', 'battle_start', 'battle_exit']);
    expect(send.mock.calls[1]?.[1]).toMatchObject({ attempt_id: 'first', attempt_event_index: 2, tutorial_active: true, tutorial_step: 2 });
    expect(send.mock.calls[2]?.[1]).toMatchObject({ attempt_id: 'second', attempt_event_index: 1, entry_source: 'restart' });
    expect(send.mock.calls[3]?.[1]).not.toHaveProperty('tutorial_step');
  });
});
