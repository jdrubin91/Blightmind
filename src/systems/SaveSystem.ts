import { HostManager } from '../core/HostManager';
import { WorldState } from '../core/WorldState';
import { GameConfig } from '../config/GameConfig';

/**
 * SaveSystem
 * 
 * Manages automated persistence for Blightmind:
 * - Periodic autosave cadence (every 30s)
 * - Autosave on page hidden (visibilitychange)
 * - Autosave on page unload (beforeunload)
 * - Supports manual sync hook before writing to storage
 */
export class SaveSystem {
    private hostManager: HostManager;
    private worldState: WorldState;
    private autosaveTimer: any = null;
    private beforeUnloadHandler: (() => void) | null = null;
    private visibilityChangeHandler: (() => void) | null = null;
    private syncCallback: (() => void) | null = null;

    constructor(hostManager: HostManager, worldState: WorldState) {
        this.hostManager = hostManager;
        this.worldState = worldState;
    }

    public getWorldState(): WorldState {
        return this.worldState;
    }

    public setSyncCallback(callback: () => void): void {
        this.syncCallback = callback;
    }

    public startAutosave(intervalMs: number = GameConfig.save.autosaveIntervalMs): void {
        this.stopAutosave();

        if (typeof setInterval !== 'undefined') {
            this.autosaveTimer = setInterval(() => {
                this.save();
            }, intervalMs);
        }

        if (typeof window !== 'undefined') {
            this.beforeUnloadHandler = () => {
                this.save();
            };
            window.addEventListener('beforeunload', this.beforeUnloadHandler);
        }

        if (typeof document !== 'undefined') {
            this.visibilityChangeHandler = () => {
                if (document.visibilityState === 'hidden') {
                    this.save();
                }
            };
            document.addEventListener('visibilitychange', this.visibilityChangeHandler);
        }
    }

    public save(): void {
        if (this.syncCallback) {
            try {
                this.syncCallback();
            } catch (err) {
                console.error('[SaveSystem] Error executing sync callback before save:', err);
            }
        }
        this.hostManager.saveState();
    }

    public stopAutosave(): void {
        if (this.autosaveTimer) {
            clearInterval(this.autosaveTimer);
            this.autosaveTimer = null;
        }

        if (typeof window !== 'undefined' && this.beforeUnloadHandler) {
            window.removeEventListener('beforeunload', this.beforeUnloadHandler);
            this.beforeUnloadHandler = null;
        }

        if (typeof document !== 'undefined' && this.visibilityChangeHandler) {
            document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
            this.visibilityChangeHandler = null;
        }
    }

    public destroy(): void {
        this.stopAutosave();
        this.syncCallback = null;
    }
}
