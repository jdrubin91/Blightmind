import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import {
    PLAYER_DIRECTIONS,
    PLAYER_IDLE_FRAME_COUNT,
    PLAYER_WALK_FRAME_COUNT,
    playerFrameKey,
    playerFramePath
} from '../core/PlayerSpriteConfig';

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
        for (const direction of PLAYER_DIRECTIONS) {
            for (let frame = 0; frame < PLAYER_IDLE_FRAME_COUNT; frame++) {
                this.load.image(playerFrameKey('idle', direction, frame), playerFramePath('idle', direction, frame));
            }

            for (let frame = 0; frame < PLAYER_WALK_FRAME_COUNT; frame++) {
                this.load.image(playerFrameKey('walk', direction, frame), playerFramePath('walk', direction, frame));
            }
        }

        this.load.image('child', 'assets/sprites/child.png');
        this.load.image('spider_bot', 'assets/sprites/spider_bot.png');
        this.load.image('stalker', 'assets/sprites/stalker.png');
        this.load.image('weeping_mass', 'assets/sprites/weeping_mass.png');
        this.load.image('tileset', 'assets/tiles/tileset.png');

        const normalTiles = [
            'bush1', 'bush2', 'bush3',
            'dirt1',
            'grass1', 'grass2',
            'rocks1', 'rocks2',
            'sapling1',
            'shortgrass1',
            'smallflowers1',
            'tallgrass1',
            'tree1',
            'youngtree1'
        ];

        const blightTiles = [
            'blightboulder1',
            'blightplant1', 'blightplant2', 'blightplant3', 'blightplant4', 'blightplant5', 'blightplant6',
            'blightrift1', 'blightrift2', 'blightrift3', 'blightrift4',
            'blightshortgrass1',
            'blightshroom1', 'blightshroom2',
            'blighttree1', 'blighttree2', 'blighttree3', 'blighttree4'
        ];

        for (const tile of normalTiles) {
            this.load.image(tile, `assets/tiles/${tile}.png`);
        }
        for (const tile of blightTiles) {
            this.load.image(tile, `assets/tiles/${tile}.png`);
        }
        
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
