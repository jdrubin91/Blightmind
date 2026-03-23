import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';

/**
 * BootScene (Assets & Core Init)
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

        // Pass global world data to registry for scene accessibility
        this.registry.set('worldState', this.worldState);
        this.registry.set('hostManager', this.hostManager);
    }

    public preload() {
        console.log('[BootScene] Filling asset buffer...');
        this.load.image('child', 'assets/sprites/child.png');
        this.load.image('spider_bot', 'assets/sprites/spider_bot.png');
        this.load.image('stalker', 'assets/sprites/stalker.png');
        this.load.image('tileset', 'assets/tiles/tileset.png');
    }

    public create() {
        console.log('[BootScene] Grid stabilized. Deploying World Map.');
        this.scene.start('MainScene');
    }
}
