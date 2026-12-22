import { BattleAttempt, type BattleEntry, type EntryScreen, type Goal, type GoalParams } from './BattleAttempt';

const COUNTER_ID = 115279136;
const TAG_URL = 'https://mc.yandex.ru/metrika/tag.js';
const GAME_VERSION = import.meta.env.VITE_GAME_VERSION || 'alpha-local';

type CounterCommand =
  | [number, 'init', { clickmap: boolean; trackLinks: boolean; webvisor: boolean }]
  | [number, 'reachGoal', Goal, GoalParams];
type Counter = ((...command: CounterCommand) => void) & { a?: CounterCommand[]; l?: number };

declare global {
  interface Window {
    ym?: Counter;
  }
}

let enabled = false;
let readySent = false;

/** Load the counter only on the published GitHub Pages game. The game never awaits it. */
export function initAnalytics(): void {
  if (!import.meta.env.PROD || enabled) return;
  const { protocol, hostname, pathname } = window.location;
  if (protocol !== 'https:' || hostname !== 'tgtawer.github.io' || !pathname.startsWith('/tiny-kingdoms/')) return;

  try {
    if (!window.ym) {
      const queue: CounterCommand[] = [];
      const stub: Counter = (...command) => { queue.push(command); };
      stub.a = queue;
      stub.l = Date.now();
      window.ym = stub;

      const script = document.createElement('script');
      script.async = true;
      script.src = TAG_URL;
      script.addEventListener('error', () => {
        enabled = false;
        queue.length = 0;
      }, { once: true });
      document.head.append(script);
    }

    window.ym(COUNTER_ID, 'init', { clickmap: false, trackLinks: false, webvisor: false });
    enabled = true;
  } catch {
    // Telemetry must not block startup.
  }
}

function sendGoal(goal: Goal, params: GoalParams): void {
  if (!enabled) return;
  try {
    window.ym?.(COUNTER_ID, 'reachGoal', goal, { ...params, game_version: GAME_VERSION });
  } catch {
    // The tracker can be unavailable or blocked by the browser.
  }
}

export function trackGameReady(screen: EntryScreen, hasCompletedLevel: boolean): void {
  if (!enabled || readySent) return;
  readySent = true;
  sendGoal('game_ready', { entry_screen: screen, has_completed_level: hasCompletedLevel });
}

export function startBattleAttempt(entry: BattleEntry): BattleAttempt | null {
  if (!enabled) return null;
  // Secure contexts support getRandomValues, including browsers without randomUUID.
  const words = crypto.getRandomValues(new Uint32Array(4));
  const id = Array.from(words, (word) => word.toString(16).padStart(8, '0')).join('');
  return new BattleAttempt(id, entry, sendGoal, () => performance.now());
}
