import Phaser from 'phaser';

/**
 * DebugFlags — Development Diagnostics and Hotkeys
 *
 * Activated when ?debug or ?debug=1 is in the URL.
 */
export class DebugFlags {
    public static readonly isDebug: boolean = typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).has('debug');

    public static isGodMode: boolean = false;

    /**
     * Installs global debug hotkeys on a scene if debug mode is active.
     */
    public static install(scene: Phaser.Scene, options: {
        onTriggerBlightNight?: () => void;
        onAddThreads?: (amount: number) => void;
        onRevealMap?: () => void;
        onTeleportToTunnel?: () => void;
        onKillVisibleEnemies?: () => void;
    }) {
        if (!this.isDebug || !scene.input.keyboard) return;

        console.log('[DebugFlags] Installing debug hotkeys (F1-F6, F9)...');

        // F1: Trigger Blight Night
        scene.input.keyboard.on('keydown-F1', () => {
            console.log('[DEBUG] F1: Forcing Blight Night trigger.');
            options.onTriggerBlightNight?.();
        });

        // F2: +500 Threads
        scene.input.keyboard.on('keydown-F2', () => {
            console.log('[DEBUG] F2: Granting 500 threads.');
            options.onAddThreads?.(500);
        });

        // F3: Reveal Entire Map
        scene.input.keyboard.on('keydown-F3', () => {
            console.log('[DEBUG] F3: Revealing full map.');
            options.onRevealMap?.();
        });

        // F4: God Mode Toggle
        scene.input.keyboard.on('keydown-F4', () => {
            this.isGodMode = !this.isGodMode;
            console.log(`[DEBUG] F4: God Mode is now ${this.isGodMode ? 'ENABLED' : 'DISABLED'}.`);
        });

        // F5: Teleport to nearest unpurified tunnel
        scene.input.keyboard.on('keydown-F5', () => {
            console.log('[DEBUG] F5: Teleporting to tunnel.');
            options.onTeleportToTunnel?.();
        });

        // F6: Kill all visible enemies
        scene.input.keyboard.on('keydown-F6', () => {
            console.log('[DEBUG] F6: Eliminating visible enemies.');
            options.onKillVisibleEnemies?.();
        });

        // F9: Wipe save & reload
        scene.input.keyboard.on('keydown-F9', () => {
            console.log('[DEBUG] F9: Wiping localStorage save and reloading.');
            localStorage.clear();
            window.location.reload();
        });
    }

    /**
     * Creates an FPS and diagnostics overlay on the HUD/Scene
     */
    public static createDiagnosticsOverlay(scene: Phaser.Scene): { update: (entityCount: number) => void } | null {
        if (!this.isDebug) return null;

        const text = scene.add.text(10, 10, 'DEBUG', {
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
