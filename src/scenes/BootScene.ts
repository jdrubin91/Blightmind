import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import { NetworkManager } from '../core/NetworkManager';

/**
 * BootScene (Assets & Core Init)
 * 
 * Preloads all visual assets and prepares the WorldState + HostManager.
 * This is where our persistent data gets restored on game launch.
 */
export class BootScene extends Phaser.Scene {
    private worldState!: WorldState;
    private hostManager!: HostManager;

    constructor() {
        super('BootScene');
    }

    public async init() {
        console.log('[BootScene] Initializing Heart of the Machine...');
        this.worldState = new WorldState();
        this.hostManager = new HostManager(this.worldState);

        // Run persistence and simulation logic
        await this.hostManager.initialize();

        // Stub out networking (Ready for multiplayer expansion)
        await NetworkManager.initialize();

        // Pass global world data to registry for scene accessibility
        this.registry.set('worldState', this.worldState);
        this.registry.set('hostManager', this.hostManager);
    }

    public preload() {
        console.log('[BootScene] Filling asset buffer...');
        this.load.image('squire', 'assets/sprites/squire.png');
        this.load.image('stalker', 'assets/sprites/stalker.png');
        this.load.image('tileset', 'assets/tiles/tileset.png');
    }

    public create() {
        console.log('[BootScene] Grid stabilized. Deploying World Map.');
        this.scene.start('WorldMapScene');
    }
}
