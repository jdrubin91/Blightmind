import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import { loadGameFonts, loadGameSettings } from '../core/GameSettings';

/**
 * BootScene (Minimal Bootloader)
 * 
 * Instantiates the logical source of truth (WorldState & HostManager)
 * and stores them in the Phaser registry, then transitions to PreloadScene.
 */
export class BootScene extends Phaser.Scene {
    constructor() {
        super('BootScene');
    }

    public init(): void {
        console.log('[BootScene] Initializing engine registry...');
        let worldState = this.registry.get('worldState');
        let hostManager = this.registry.get('hostManager');

        if (!worldState) {
            worldState = new WorldState();
            this.registry.set('worldState', worldState);
        }

        if (!hostManager) {
            hostManager = new HostManager(worldState);
            this.registry.set('hostManager', hostManager);
        }

        loadGameSettings(this.registry);
    }

    public async create(): Promise<void> {
        await loadGameFonts();
        console.log('[BootScene] Registry online. Handing off to PreloadScene.');
        this.scene.start('PreloadScene');
    }
}
