import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import { TrapInventory } from '../traps/TrapInventory';
import { GameConfig } from '../config/GameConfig';

/**
 * TitleScene
 * 
 * Atmospheric title and main menu:
 * - Continue existing voyage
 * - New Voyage
 * - Controls guide modal
 */
export class TitleScene extends Phaser.Scene {
    private controlsContainer?: Phaser.GameObjects.Container;

    constructor() {
        super('TitleScene');
    }

    public create(): void {
        const width = this.cameras.main.width;
        const height = this.cameras.main.height;

        const hostManager: HostManager = this.registry.get('hostManager');
        const hasSave = hostManager?.hasSave() ?? false;

        // Background gradient / overlay
        const bg = this.add.graphics();
        bg.fillStyle(0x0b0a10, 1);
        bg.fillRect(0, 0, width, height);

        // Decorative background map tint if loaded
        if (this.textures.exists('map_bg')) {
            const mapBg = this.add.image(width / 2, height / 2, 'map_bg');
            mapBg.setDisplaySize(width, height);
            mapBg.setAlpha(0.12);
            mapBg.setTint(0x4a3b69);
        }

        // Title text
        this.add.text(width / 2, height * 0.28, 'BLIGHTMIND', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '56px',
            color: '#e2d7c5',
            stroke: '#181425',
            strokeThickness: 6
        }).setOrigin(0.5);

        // Subtitle
        this.add.text(width / 2, height * 0.36, 'The Loom is Broken. The Blight Remembers.', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '16px',
            color: '#938499'
        }).setOrigin(0.5);

        // Menu buttons
        const menuY = height * 0.52;
        const spacing = 52;

        this.createButton(
            width / 2,
            menuY,
            'CONTINUE VOYAGE',
            hasSave,
            () => this.startVoyage(false)
        );

        this.createButton(
            width / 2,
            menuY + spacing,
            'NEW VOYAGE',
            true,
            () => this.startVoyage(true)
        );

        this.createButton(
            width / 2,
            menuY + spacing * 2,
            'CONTROLS & HOW TO SURVIVE',
            true,
            () => this.showControlsModal()
        );

        // Footer version / tip
        this.add.text(width / 2, height * 0.92, 'Single-player Tactical Survival RPG • V2.0 Vertical Slice', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '13px',
            color: '#5a4f66'
        }).setOrigin(0.5);

        // Keyboard navigation
        this.input.keyboard?.on('keydown-ENTER', () => {
            if (this.controlsContainer?.visible) {
                this.controlsContainer.setVisible(false);
            } else if (hasSave) {
                this.startVoyage(false);
            } else {
                this.startVoyage(true);
            }
        });

        this.input.keyboard?.on('keydown-ESC', () => {
            if (this.controlsContainer?.visible) {
                this.controlsContainer.setVisible(false);
            }
        });
    }

    private createButton(
        x: number,
        y: number,
        label: string,
        enabled: boolean,
        onClick: () => void
    ): Phaser.GameObjects.Text {
        const btn = this.add.text(x, y, label, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '20px',
            color: enabled ? '#d0c8b0' : '#494452',
            backgroundColor: enabled ? '#181425' : '#0e0b14',
            padding: { x: 20, y: 10 }
        })
            .setOrigin(0.5)
            .setStroke('#2a233c', enabled ? 2 : 1);

        if (enabled) {
            btn.setInteractive({ useHandCursor: true });
            btn.on('pointerover', () => {
                btn.setColor('#ffffff');
                btn.setBackgroundColor('#2e2547');
            });
            btn.on('pointerout', () => {
                btn.setColor('#d0c8b0');
                btn.setBackgroundColor('#181425');
            });
            btn.on('pointerup', onClick);
        }

        return btn;
    }

    private startVoyage(isNewVoyage: boolean): void {
        const hostManager: HostManager = this.registry.get('hostManager');
        const worldState: WorldState = this.registry.get('worldState');

        if (isNewVoyage) {
            console.log('[TitleScene] Resetting voyage for a new journey...');
            hostManager.clearSave();
            TrapInventory.resetAll();
            const mapGrid = this.cache?.json?.get('map_grid');
            worldState.resetForNewVoyage(mapGrid);
            hostManager.saveState();
        }

        console.log('[TitleScene] Starting MainScene and launching HudScene...');
        this.scene.start('MainScene');
        this.scene.launch('HudScene');
    }

    private showControlsModal(): void {
        if (this.controlsContainer) {
            this.controlsContainer.setVisible(true);
            return;
        }

        const width = this.cameras.main.width;
        const height = this.cameras.main.height;

        this.controlsContainer = this.add.container(0, 0);

        const overlay = this.add.graphics();
        overlay.fillStyle(0x0b0a10, 0.88);
        overlay.fillRect(0, 0, width, height);

        const panel = this.add.graphics();
        panel.fillStyle(0x181425, 0.98);
        panel.lineStyle(2, 0x4a3b69, 1);
        panel.fillRoundedRect(width / 2 - 300, height / 2 - 220, 600, 440, 10);
        panel.strokeRoundedRect(width / 2 - 300, height / 2 - 220, 600, 440, 10);

        const modalTitle = this.add.text(width / 2, height / 2 - 185, 'EXPEDITION CONTROLS', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '26px',
            color: '#e2d7c5'
        }).setOrigin(0.5);

        const controlsText = [
            '• MOVE: W, A, S, D  or  Left Analog Stick',
            '• AIM: Mouse Pointer  or  Right Analog Stick',
            '• DRAW BOW: Left Mouse Button  or  F  or  Pad A',
            '  (Hold to charge; release to fire; full draw = White-Root shot)',
            '• SWITCH ARROWS: Q  or  Mouse Wheel (Damage / Tracking)',
            '• DODGE ROLL: Spacebar  or  Pad RB',
            '• INTERACT: E  or  Pad B (Tunnels, Fragments, Repairs, Beacons)',
            '• WEAVER\'S WATCH: TAB  or  Pad Select (ESC closes)',
            '• SELECT TRAPS: 1 Vine-Snare, 2 Glass-Spikes, 3 Noisemaker',
            '• PLACE TRAP: T  or  Pad X (Deploy selected trap at your feet)',
            '• HOLLOW HAVEN BUILD: Z Wall, X Sentry, C Spikes, V Pit, B Repair'
        ].join('\n');

        const details = this.add.text(width / 2, height / 2 - 140, controlsText, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#b0a6bf',
            lineSpacing: 8
        }).setOrigin(0.5, 0);

        const closeBtn = this.add.text(width / 2, height / 2 + 180, '[ CLOSE (ESC) ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '16px',
            color: '#e2d7c5',
            backgroundColor: '#2e2547',
            padding: { x: 16, y: 8 }
        })
            .setOrigin(0.5)
            .setInteractive({ useHandCursor: true });

        closeBtn.on('pointerup', () => {
            this.controlsContainer?.setVisible(false);
        });

        this.controlsContainer.add([overlay, panel, modalTitle, details, closeBtn]);
    }
}
