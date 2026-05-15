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

    public init() {
        console.log('[BootScene] Initializing Heart of the Machine...');
        this.worldState = new WorldState();
        this.hostManager = new HostManager(this.worldState);

        // Pass global world data to registry for scene accessibility
        this.registry.set('worldState', this.worldState);
        this.registry.set('hostManager', this.hostManager);
    }

    public preload() {
        console.log('[BootScene] Filling asset buffer...');
        this.load.spritesheet('player_atlas', 'assets/sprites/childv2_resized_512.png', { frameWidth: 512, frameHeight: 512 });
        this.load.spritesheet('player_v2_south', 'assets/sprites/childv2_walking_south.png', { frameWidth: 313, frameHeight: 627 });
        this.load.image('child', 'assets/sprites/child.png');
        this.load.image('spider_bot', 'assets/sprites/spider_bot.png');
        this.load.image('stalker', 'assets/sprites/stalker.png');
        this.load.image('weeping_mass', 'assets/sprites/weeping_mass.png');
        this.load.image('tileset', 'assets/tiles/tileset.png');
        
        // Ensure HostManager (Persistence) completes before we proceed
        // NOTE: This will delay the 'create' call until the promise resolves
        this.load.once('complete', async () => {
             await this.hostManager.initialize();
        });
    }

    public create() {
        console.log('[BootScene] Grid stabilized. Deploying World Map.');
        this.scene.start('MainScene');
    }
}
