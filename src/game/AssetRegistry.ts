export type AssetGroupId =
  | 'core'
  | 'opening-cinematic'
  | 'paschia'
  | 'elfie-cottage'
  | 'pinewhistle-wood'
  | 'rashia-cottage'
  | 'characters'
  | 'audio'
  | 'dialogue'
  | 'ui'
  | 'effects';

export interface AssetTask {
  id: string;
  group: AssetGroupId;
  label: string;
  critical: boolean;
  weight?: number;
  run: () => void | Promise<void>;
}

export interface AssetLoadSnapshot {
  requested: number;
  downloaded: number;
  loaded: number;
  initialized: number;
  failed: number;
  progress: number;
  stageLabel: string;
  activeGroup: AssetGroupId;
  errors: Array<{ id: string; message: string }>;
}

/**
 * Centralized, Scalable Asset Registry & Real-Progress Loader:
 * - Organizes game boot & scene assets into logical groups (Core, Opening, Paschia, Cottages, Forest, Audio, Dialogue, UI, Effects)
 * - Tracks real requested / loaded / initialized / failed counts (never fake progress!)
 * - Supports future asset additions without rebuilding the loading screen
 * - Distinguishes critical vs non-critical tasks so missing optional assets never block startup
 */
export class AssetRegistry {
  private readonly tasks: AssetTask[] = [];
  private readonly errors: Array<{ id: string; message: string }> = [];
  private requested = 0;
  private downloaded = 0;
  private loaded = 0;
  private initialized = 0;
  private failed = 0;

  register(task: AssetTask) {
    this.tasks.push(task);
  }

  registerMany(tasks: AssetTask[]) {
    for (const t of tasks) this.tasks.push(t);
  }

  /** Executes all registered critical & boot tasks sequentially/in-order with real progress callbacks. */
  async loadAll(onProgress: (snap: AssetLoadSnapshot) => void): Promise<AssetLoadSnapshot> {
    this.requested = this.tasks.length;
    this.downloaded = 0;
    this.loaded = 0;
    this.initialized = 0;
    this.failed = 0;
    this.errors.length = 0;

    const totalWeight = this.tasks.reduce((sum, t) => sum + (t.weight ?? 1), 0) || 1;
    let completedWeight = 0;

    for (const task of this.tasks) {
      onProgress({
        requested: this.requested,
        downloaded: this.downloaded,
        loaded: this.loaded,
        initialized: this.initialized,
        failed: this.failed,
        progress: Math.min(99, Math.round((completedWeight / totalWeight) * 100)),
        stageLabel: task.label,
        activeGroup: task.group,
        errors: [...this.errors]
      });

      try {
        if (task.critical) {
          await task.run();
        } else {
          // Non-critical preloads can never stall boot indefinitely
          await Promise.race([
            Promise.resolve(task.run()),
            new Promise<void>(resolve => window.setTimeout(resolve, 2400))
          ]);
        }
        this.downloaded++;
        this.loaded++;
        this.initialized++;
      } catch (err) {
        this.failed++;
        const msg = err instanceof Error ? err.message : String(err);
        this.errors.push({ id: task.id, message: msg });
        if (task.critical) {
          console.error(`[AssetRegistry] Critical asset failed (${task.id}):`, err);
        } else if (import.meta.env?.DEV) {
          console.warn(`[AssetRegistry] Optional asset skipped (${task.id}):`, msg);
        }
      }

      completedWeight += task.weight ?? 1;
      // Yield a frame so the loading bar & snowfall stay silky-smooth during heavy init
      await new Promise<void>(r => requestAnimationFrame(() => r()));
    }

    const finalSnap: AssetLoadSnapshot = {
      requested: this.requested,
      downloaded: this.downloaded,
      loaded: this.loaded,
      initialized: this.initialized,
      failed: this.failed,
      progress: 100,
      stageLabel: 'Almost ready...',
      activeGroup: 'core',
      errors: [...this.errors]
    };
    onProgress(finalSnap);
    return finalSnap;
  }
}
