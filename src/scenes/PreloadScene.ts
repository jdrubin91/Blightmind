import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import { TextureGenerator } from '../utils/TextureGenerator';
import { loadAssetManifest, registerAnimations } from '../config/AssetManifest';
import { GameConfig } from '../config/GameConfig';
import { ensureV3FallbackTextures, registerV3Animations } from '../config/V3Assets';

/**
 * PreloadScene
 * 
 * Displays a loading progress bar while fetching all assets in AssetManifest.
 * On completion, handles save state resolution and animation registration,
 * then hands off to TitleScene.
 */
export class PreloadScene extends Phaser.Scene {
    private progressBar!: Phaser.GameObjects.Graphics;
    private progressBox!: Phaser.GameObjects.Graphics;
    private loadingText!: Phaser.GameObjects.Text;
    private percentText!: Phaser.GameObjects.Text;

    constructor() {
        super('PreloadScene');
    }

    public preload(): void {
        const width = this.cameras.main.width;
        const height = this.cameras.main.height;

        this.progressBox = this.add.graphics();
        this.progressBar = this.add.graphics();

        this.progressBox.fillStyle(0x13101b, 0.9);
        this.progressBox.fillRect(width / 2 - 160, height / 2 - 25, 320, 50);

        this.loadingText = this.add.text(width / 2, height / 2 - 55, 'Awakening the Loom...', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '18px',
            color: '#bfae98'
        }).setOrigin(0.5);

        this.percentText = this.add.text(width / 2, height / 2, '0%', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#d0c8b0'
        }).setOrigin(0.5);

        this.load.on('progress', (value: number) => {
            this.progressBar.clear();
            this.progressBar.fillStyle(0x4a3b69, 1);
            this.progressBar.fillRect(width / 2 - 150, height / 2 - 15, 300 * value, 30);
            this.percentText.setText(`${Math.floor(value * 100)}%`);
        });

        this.load.on('complete', () => {
            if (this.progressBar) this.progressBar.destroy();
            if (this.progressBox) this.progressBox.destroy();
            if (this.loadingText) this.loadingText.destroy();
            if (this.percentText) this.percentText.destroy();
        });

        loadAssetManifest(this);
    }

    public async create(): Promise<void> {
        console.log('[PreloadScene] Generating tactical fallback textures...');
        TextureGenerator.generateFallbackTextures(this);
        ensureV3FallbackTextures(this);

        console.log('[PreloadScene] Registering core animations...');
        registerAnimations(this);
        registerV3Animations(this);

        const worldState: WorldState = this.registry.get('worldState');
        const hostManager: HostManager = this.registry.get('hostManager');

        const hadSave = hostManager.hasSave();
        if (!hadSave) {
            console.log('[PreloadScene] Fresh voyage detected. Preparing initial world state without creating a save...');
            const mapGrid = this.cache.json.get('map_grid');
            worldState.resetForNewVoyage(mapGrid);
        } else {
            console.log('[PreloadScene] Preserving existing saved world state and calculating offline drift...');
            await hostManager.initialize();
        }

        console.log('[PreloadScene] Assets and territory stabilized. Launching TitleScene.');
        this.scene.start('TitleScene');
    }
}
