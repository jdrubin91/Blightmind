import Phaser from 'phaser';
import { GameConfig } from './GameConfig';

export interface DebugInstallOptions {
    onTriggerBlightNight?: () => void;
    onAddThreads?: (amount: number) => void;
    onRevealMap?: () => void;
    onTeleportToTunnel?: () => void;
    onKillVisibleEnemies?: () => void;
}

export function isDebugQueryActive(search: string = typeof window !== 'undefined' ? window.location.search : ''): boolean {
    if (!search) return false;
    const params = new URLSearchParams(search);
    if (!params.has('debug')) return false;
    const value = params.get('debug');
    return value !== '0' && value !== 'false';
}

/**
 * DebugFlags — Development Diagnostics and Hotkeys
 *
 * Activated when ?debug or ?debug=1 is in the URL.
 */
export class DebugFlags {
    private static debugOverride: boolean | null = null;
    private static installedHandlers = new WeakMap<Phaser.Scene, Array<{ event: string; fn: (...args: any[]) => void }>>();

    public static get isDebug(): boolean {
        return this.debugOverride !== null ? this.debugOverride : isDebugQueryActive();
    }

    public static get enabled(): boolean {
        return this.isDebug;
    }

    public static setDebugOverride(value: boolean | null): void {
        this.debugOverride = value;
    }

    public static isGodMode: boolean = false;

    /**
     * Installs global debug hotkeys on a scene if debug mode is active.
     */
    public static install(scene: Phaser.Scene, options: DebugInstallOptions = {}) {
        if (!this.enabled || !scene.input?.keyboard || typeof scene.input.keyboard.on !== 'function') return;

        // Prevent duplicate bindings if called more than once on the same scene
        this.uninstall(scene);

        console.log('[DebugFlags] Installing debug hotkeys (F1-F6, F9)...');
        const handlers: Array<{ event: string; fn: (...args: any[]) => void }> = [];
        const bind = (event: string, fn: (event?: KeyboardEvent, ...args: any[]) => void) => {
            const wrapped = (ev?: KeyboardEvent, ...args: any[]) => {
                ev?.preventDefault?.();
                fn(ev, ...args);
            };
            scene.input.keyboard!.on(event, wrapped);
            handlers.push({ event, fn: wrapped });
        };

        // F1: Trigger Blight Night (only if callback provided; BlightNightSystem also gates F1 on DebugFlags.enabled)
        if (options.onTriggerBlightNight) {
            bind('keydown-F1', () => {
                console.log('[DEBUG] F1: Forcing Blight Night trigger.');
                options.onTriggerBlightNight?.();
            });
        }

        // F2: +500 Threads
        bind('keydown-F2', () => {
            console.log('[DEBUG] F2: Granting 500 threads.');
            options.onAddThreads?.(500);
        });

        // F3: Reveal Entire Map
        bind('keydown-F3', () => {
            console.log('[DEBUG] F3: Revealing full map.');
            options.onRevealMap?.();
        });

        // F4: God Mode Toggle
        bind('keydown-F4', () => {
            this.isGodMode = !this.isGodMode;
            console.log(`[DEBUG] F4: God Mode is now ${this.isGodMode ? 'ENABLED' : 'DISABLED'}.`);
        });

        // F5: Teleport to nearest unpurified tunnel
        bind('keydown-F5', () => {
            console.log('[DEBUG] F5: Teleporting to tunnel.');
            options.onTeleportToTunnel?.();
        });

        // F6: Kill all visible enemies
        bind('keydown-F6', () => {
            console.log('[DEBUG] F6: Eliminating visible enemies.');
            options.onKillVisibleEnemies?.();
        });

        // F9: Wipe save & reload
        bind('keydown-F9', () => {
            console.log('[DEBUG] F9: Wiping localStorage save and reloading.');
            if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') {
                localStorage.clear();
            }
            window.location.reload();
        });

        this.installedHandlers.set(scene, handlers);
    }

    /**
     * Removes debug hotkey listeners previously installed on the given scene.
     */
    public static uninstall(scene: Phaser.Scene): void {
        const handlers = this.installedHandlers.get(scene);
        if (!handlers) return;
        if (scene.input?.keyboard && typeof scene.input.keyboard.off === 'function') {
            for (const { event, fn } of handlers) {
                scene.input.keyboard.off(event, fn);
            }
        }
        this.installedHandlers.delete(scene);
    }

    /**
     * Creates an FPS and diagnostics overlay on the HUD/Scene
     */
    public static createDiagnosticsOverlay(scene: Phaser.Scene): { update: (entityCount: number) => void } | null {
        if (!this.isDebug) return null;

        const text = scene.add.text(10, 10, 'DEBUG', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '12px',
            color: '#00ff88',
            backgroundColor: '#000000aa',
            padding: { x: 6, y: 4 }
        }).setScrollFactor(0).setDepth(9999);

        return {
            update: (entityCount: number) => {
                const fps = Math.round(scene.game.loop.actualFps);
                text.setText(`FPS: ${fps} | ENTITIES: ${entityCount} | GOD: ${this.isGodMode ? 'ON' : 'OFF'}`);
            }
        };
    }
}
