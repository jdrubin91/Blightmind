import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import { TrapInventory } from '../traps/TrapInventory';
import { GameConfig } from '../config/GameConfig';
import { isCompactPortraitViewport } from '../core/TouchInput';
import { ChargeReticle } from '../ui/ChargeReticle';
import { AudioSystem } from '../systems/AudioSystem';
import { SaveManagerV3 } from '../state/SaveManagerV3';

/**
 * TitleScene
 * 
 * Atmospheric title and main menu:
 * - Continue existing voyage
 * - New Voyage (with brass overwrite confirmation modal when a save exists)
 * - Controls guide modal
 */
export class TitleScene extends Phaser.Scene {
    private controlsContainer?: Phaser.GameObjects.Container;
    private confirmContainer?: Phaser.GameObjects.Container;
    private confirmModalObjects: Array<{ setVisible?: (v: boolean) => any }> = [];
    private confirmModalOpen: boolean = false;
    private keyEnterHandler?: () => void;
    private keyEscHandler?: () => void;

    constructor() {
        super('TitleScene');
    }

    public create(): void {
        ChargeReticle.restoreCanvasCursor(this.game);
        this.confirmModalOpen = false;
        this.confirmModalObjects = [];
        this.confirmContainer = undefined;
        this.controlsContainer = undefined;

        const audio = AudioSystem.getInstance(this);
        audio.setMusicSlot('title');
        audio.setDeepPulseProximity(0);

        const width = this.cameras.main.width;
        const height = this.cameras.main.height;
        const compact = isCompactPortraitViewport();

        const hostManager: HostManager = this.registry.get('hostManager');
        const hasSave = (hostManager?.hasSave() ?? false) || SaveManagerV3.hasAnySave();

        // Background gradient / overlay
        const bg = this.add.graphics();
        bg.fillStyle(0x0b0a10, 1);
        bg.fillRect(0, 0, width, height);

        // ART-07 Title Key Art with subtle dark readability scrim (fallback to map_bg tint)
        if (this.textures?.exists?.('ui_title_bg') && typeof this.add?.image === 'function') {
            const titleBg = this.add.image(width / 2, height / 2, 'ui_title_bg');
            titleBg.setDisplaySize(width, height);
            const scrim = this.add.graphics();
            scrim.fillStyle(0x0b0a10, 0.48);
            scrim.fillRect(0, 0, width, height);
        } else if (this.textures?.exists?.('map_bg') && typeof this.add?.image === 'function') {
            const mapBg = this.add.image(width / 2, height / 2, 'map_bg');
            mapBg.setDisplaySize(width, height);
            mapBg.setAlpha(0.12);
            mapBg.setTint(0x4a3b69);
        }

        // ART-07 Brass Logo (fallback to crisp Pixelify Sans title text)
        if (this.textures?.exists?.('ui_logo') && typeof this.add?.image === 'function') {
            const logo = this.add.image(width / 2, Math.round(height * 0.21), 'ui_logo');
            logo.setOrigin?.(0.5);
            if (width < 700 && typeof logo.setScale === 'function') {
                logo.setScale(Math.max(0.5, (width - 40) / 640));
            }
        } else {
            this.add.text(width / 2, height * 0.28, 'BLIGHTMIND', {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: compact ? '68px' : '56px',
                color: '#e2d7c5',
                stroke: '#181425',
                strokeThickness: 6
            }).setOrigin(0.5);
        }

        // Subtitle
        this.add.text(width / 2, height * 0.37, 'The Loom is Broken. The Blight Remembers.', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '20px' : '16px',
            color: '#d8ccb8',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(0.5);

        // Menu buttons
        const menuY = height * 0.52;
        const spacing = compact ? 66 : 52;

        this.createButton(
            width / 2,
            menuY,
            'CONTINUE VOYAGE',
            hasSave,
            () => this.startVoyage(false),
            compact
        );

        this.createButton(
            width / 2,
            menuY + spacing,
            'NEW VOYAGE',
            true,
            () => this.requestNewVoyage(),
            compact
        );

        this.createButton(
            width / 2,
            menuY + spacing * 2,
            'CONTROLS & HOW TO SURVIVE',
            true,
            () => this.showControlsModal(),
            compact
        );

        // Footer version / tip
        this.add.text(width / 2, height * 0.92, 'Single-player Action-Adventure • V3.0 Hollow Courtyard', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '16px' : '13px',
            color: '#5a4f66'
        }).setOrigin(0.5);

        // Keyboard navigation
        this.keyEnterHandler = () => {
            if (this.confirmModalOpen) {
                return;
            }
            if (this.controlsContainer?.visible) {
                this.controlsContainer.setVisible(false);
            } else if (hasSave) {
                this.startVoyage(false);
            } else {
                this.startVoyage(true);
            }
        };
        this.keyEscHandler = () => {
            if (this.confirmModalOpen) {
                this.cancelNewVoyage();
            } else if (this.controlsContainer?.visible) {
                this.controlsContainer.setVisible(false);
            }
        };

        this.input?.keyboard?.on?.('keydown-ENTER', this.keyEnterHandler);
        this.input?.keyboard?.on?.('keydown-ESC', this.keyEscHandler);
        this.events?.on?.('shutdown', () => {
            if (this.keyEnterHandler) this.input?.keyboard?.off?.('keydown-ENTER', this.keyEnterHandler);
            if (this.keyEscHandler) this.input?.keyboard?.off?.('keydown-ESC', this.keyEscHandler);
            AudioSystem.getInstance(this).detachScene(this);
        });
    }

    private createButton(
        x: number,
        y: number,
        label: string,
        enabled: boolean,
        onClick: () => void,
        compact: boolean = false
    ): Phaser.GameObjects.Text {
        const btn = this.add.text(x, y, label, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '25px' : '20px',
            color: enabled ? '#d0c8b0' : '#494452',
            backgroundColor: enabled ? '#181425' : '#0e0b14',
            padding: { x: compact ? 26 : 20, y: compact ? 13 : 10 }
        })
            .setOrigin(0.5)
            .setStroke('#2a233c', enabled ? 2 : 1);

        if (enabled) {
            btn.setInteractive({ useHandCursor: true });
            btn.on('pointerover', () => {
                btn.setColor('#ffffff');
                btn.setBackgroundColor('#2e2547');
                AudioSystem.playFromScene(this, 'sfx_ui_move');
            });
            btn.on('pointerout', () => {
                btn.setColor('#d0c8b0');
                btn.setBackgroundColor('#181425');
            });
            btn.on('pointerup', () => {
                AudioSystem.playFromScene(this, 'sfx_ui_select');
                onClick();
            });
        }

        return btn;
    }

    public requestNewVoyage(): void {
        const hostManager: HostManager | undefined = this.registry?.get?.('hostManager');
        const hasSave = (hostManager?.hasSave?.() ?? false) || SaveManagerV3.hasAnySave();
        if (hasSave) {
            this.showOverwriteConfirmModal();
        } else {
            this.startVoyage(true);
        }
    }

    public isConfirmModalOpen(): boolean {
        return this.confirmModalOpen;
    }

    public showOverwriteConfirmModal(): void {
        this.confirmModalOpen = true;
        if (this.confirmContainer || this.confirmModalObjects.length > 0) {
            this.confirmContainer?.setVisible?.(true);
            this.confirmModalObjects.forEach(o => o.setVisible?.(true));
            return;
        }

        const width = this.cameras?.main?.width ?? 1280;
        const height = this.cameras?.main?.height ?? 720;
        const compact = isCompactPortraitViewport();
        const cx = width / 2;
        const cy = height / 2;
        const boxW = compact ? 620 : 500;
        const boxH = compact ? 280 : 220;

        const overlay = this.add.graphics?.();
        if (overlay) {
            overlay.fillStyle(0x050408, 0.84);
            overlay.fillRect(0, 0, width, height);
            overlay.setDepth?.(40);
        }

        const panel = this.add.graphics?.();
        if (panel) {
            panel.fillStyle(GameConfig.ui.darkGlass, 0.98);
            panel.fillRoundedRect?.(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 8);
            panel.lineStyle?.(2, GameConfig.ui.brassLight, 1);
            panel.strokeRoundedRect?.(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 8);
            panel.lineStyle?.(1, GameConfig.ui.brassDark, 0.8);
            panel.strokeRoundedRect?.(cx - boxW / 2 + 4, cy - boxH / 2 + 4, boxW - 8, boxH - 8, 6);
            panel.setDepth?.(41);
        }

        const title = this.add.text(cx, cy - boxH * 0.28, 'OVERWRITE EXISTING VOYAGE?', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '26px' : '22px',
            color: '#f2d9a2',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(42);

        const body = this.add.text(
            cx,
            cy - boxH * 0.05,
            'Your current Heart-Stone, territory, and Weaver progress will be unravelled.',
            {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: compact ? '17px' : '14px',
                color: '#bfb3a0',
                align: 'center',
                wordWrap: { width: boxW - 48 }
            }
        ).setOrigin(0.5).setDepth(42);

        const confirmBtn = this.add.text(cx - 108, cy + boxH * 0.26, '[ CONFIRM NEW VOYAGE ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '18px' : '15px',
            color: '#ffd38a',
            backgroundColor: '#3a221d',
            padding: { x: 14, y: 8 }
        }).setOrigin(0.5).setDepth(42);
        confirmBtn.setInteractive?.({ useHandCursor: true });
        confirmBtn.on?.('pointerover', () => confirmBtn.setColor('#ffffff'));
        confirmBtn.on?.('pointerout', () => confirmBtn.setColor('#ffd38a'));
        confirmBtn.on?.('pointerup', () => this.confirmNewVoyage());

        const cancelBtn = this.add.text(cx + 122, cy + boxH * 0.26, '[ CANCEL ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '18px' : '15px',
            color: '#d0c8b0',
            backgroundColor: '#1e192b',
            padding: { x: 16, y: 8 }
        }).setOrigin(0.5).setDepth(42);
        cancelBtn.setInteractive?.({ useHandCursor: true });
        cancelBtn.on?.('pointerover', () => cancelBtn.setColor('#ffffff'));
        cancelBtn.on?.('pointerout', () => cancelBtn.setColor('#d0c8b0'));
        cancelBtn.on?.('pointerup', () => this.cancelNewVoyage());

        const items = [overlay, panel, title, body, confirmBtn, cancelBtn].filter(Boolean) as any[];
        this.confirmModalObjects = items;
        if (typeof this.add.container === 'function') {
            this.confirmContainer = this.add.container(0, 0, items);
            this.confirmContainer.setDepth?.(40);
        }
    }

    public confirmNewVoyage(): void {
        AudioSystem.playFromScene(this, 'sfx_ui_select');
        this.hideOverwriteConfirmModal();
        this.startVoyage(true);
    }

    public cancelNewVoyage(): void {
        AudioSystem.playFromScene(this, 'sfx_ui_back');
        this.hideOverwriteConfirmModal();
    }

    private hideOverwriteConfirmModal(): void {
        this.confirmModalOpen = false;
        this.confirmContainer?.setVisible?.(false);
        this.confirmModalObjects.forEach(o => o.setVisible?.(false));
    }

    private startVoyage(isNewVoyage: boolean): void {
        const hostManager: HostManager = this.registry.get('hostManager');
        const worldState: WorldState = this.registry.get('worldState');

        if (isNewVoyage) {
            console.log('[TitleScene] Resetting voyage for a new journey...');
            hostManager?.clearSave();
            TrapInventory.resetAll();
            const mapGrid = this.cache?.json?.get('map_grid');
            worldState?.resetForNewVoyage(mapGrid);
            hostManager?.saveState();
            SaveManagerV3.resetSlotForNewVoyage(0);
        }

        const activeSlot = isNewVoyage ? 0 : SaveManagerV3.getActiveSlot();
        console.log('[TitleScene] Starting PlayScene (V3.0 Courtyard) and launching V3HudScene...');
        this.scene.start('PlayScene', { slotIndex: activeSlot, isNewVoyage });
        this.scene.launch('V3HudScene');
    }

    private showControlsModal(): void {
        if (this.controlsContainer) {
            this.controlsContainer.setVisible(true);
            (this.controlsContainer as any).list?.forEach?.((child: any) => child?.setVisible?.(true));
            return;
        }

        const width = this.cameras.main.width;
        const height = this.cameras.main.height;

        this.controlsContainer = this.add.container(0, 0);
        this.controlsContainer.setDepth?.(40);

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
            '• MOVE: W, A, S, D  or  Arrow Keys  or  Left Touch Stick',
            '• PULL & SHOOT BOW (Main Controller): Drag Back on Screen (or F / Pad RT)',
            '  (Pull further for full power; slide back inside center to cancel)',
            '• ACROBATIC DODGE-ROLL (Independent Direction & i-frames): Right-Click (RMB) or Spacebar',
            '  (Desktop rolls directly toward cursor! Mobile: Fast Directional Flick on Right Screen or ROLL Pill)',
            '• SWITCH ARROWS: Click HUD Pills  or  Q / 1-2-3 / Mouse Wheel',
            '  (1 White-Root [∞ Pierce], 2 Shock-Bolt [20E Chain Stun], 3 Vine-Barb [15E Root+Mark])',
            '• USE WORLD OBJECTS: Click / Tap Shrines, Terminals, Chests, Levers (or E)',
            '• MENDING SPOOLS: Click Top-Left Spools (or R) — also Auto-Mends on lethal hits!',
            '• SPARKY COMPANION: Automatically Stuns incoming threats & swoops to collect loot!'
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
            AudioSystem.playFromScene(this, 'sfx_ui_back');
            this.controlsContainer?.setVisible(false);
        });

        this.controlsContainer.add([overlay, panel, modalTitle, details, closeBtn]);
    }
}
