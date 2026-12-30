import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import { TrapInventory } from '../traps/TrapInventory';
import { GameConfig } from '../config/GameConfig';
import { isCompactPortraitViewport } from '../core/TouchInput';
import { ChargeReticle } from '../ui/ChargeReticle';
import { AudioSystem } from '../systems/AudioSystem';
import { SaveManagerV3, SaveSlotIndex } from '../state/SaveManagerV3';
import { getZoneById } from '../world/ZoneRegistry';

export function formatVoyagePlayTime(ms: number): string {
    const totalSec = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatZoneDisplayName(zoneId: string): string {
    if (!zoneId) return 'Unknown Ruins';
    const zone = getZoneById(zoneId);
    const raw = zone.id === zoneId ? zone.name : zoneId.replace(/_/g, ' ');
    return raw
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * TitleScene
 * 
 * Atmospheric title and main menu:
 * - Continue existing voyage
 * - New Voyage (with brass overwrite confirmation modal when a save exists)
 * - 3-Slot Save Select modal (blightmind_v3_slot_0..2)
 * - Controls guide modal
 */
export class TitleScene extends Phaser.Scene {
    private controlsContainer?: Phaser.GameObjects.Container;
    private confirmContainer?: Phaser.GameObjects.Container;
    private saveSlotsContainer?: Phaser.GameObjects.Container;
    private saveSlotsModalObjects: Array<{ destroy?: () => any }> = [];
    private saveSlotsModalOpen: boolean = false;
    private pendingEraseSlot: SaveSlotIndex | null = null;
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
        this.saveSlotsModalOpen = false;
        this.saveSlotsModalObjects = [];
        this.saveSlotsContainer = undefined;
        this.pendingEraseSlot = null;
        this.controlsContainer = undefined;

        const audio = AudioSystem.getInstance(this);
        audio.setMusicSlot('title');
        audio.setCombatIntensity(0);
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
        const menuY = height * 0.48;
        const spacing = compact ? 58 : 48;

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
            'VOYAGE SLOTS [1 / 2 / 3]',
            true,
            () => this.showSaveSlotsModal(),
            compact
        );

        this.createButton(
            width / 2,
            menuY + spacing * 3,
            'CONTROLS & HOW TO SURVIVE',
            true,
            () => this.showControlsModal(),
            compact
        );

        // Footer version / tip
        this.add.text(width / 2, height * 0.92, 'Single-player Action-Adventure • V3.0 Hollow Haven', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '16px' : '13px',
            color: '#5a4f66'
        }).setOrigin(0.5);

        // Keyboard navigation
        this.keyEnterHandler = () => {
            if (this.confirmModalOpen || this.saveSlotsModalOpen) {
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
            } else if (this.saveSlotsModalOpen) {
                this.hideSaveSlotsModal();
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

    private startVoyage(isNewVoyage: boolean, slotOverride?: SaveSlotIndex): void {
        const hostManager: HostManager = this.registry.get('hostManager');
        const worldState: WorldState = this.registry.get('worldState');
        const targetSlot: SaveSlotIndex =
            slotOverride !== undefined
                ? slotOverride
                : isNewVoyage
                    ? 0
                    : SaveManagerV3.getActiveSlot();

        if (isNewVoyage) {
            console.log(`[TitleScene] Resetting voyage in slot ${targetSlot + 1} for a new journey...`);
            hostManager?.clearSave();
            TrapInventory.resetAll();
            const mapGrid = this.cache?.json?.get('map_grid');
            worldState?.resetForNewVoyage(mapGrid);
            hostManager?.saveState();
            SaveManagerV3.resetSlotForNewVoyage(targetSlot);
        } else {
            SaveManagerV3.setActiveSlot(targetSlot);
        }

        console.log(`[TitleScene] Starting PlayScene (Slot ${targetSlot + 1}) and launching V3HudScene...`);
        this.scene.start('PlayScene', { slotIndex: targetSlot, isNewVoyage });
        this.scene.launch('V3HudScene');
    }

    public isSaveSlotsModalOpen(): boolean {
        return this.saveSlotsModalOpen;
    }

    public selectSaveSlot(slotIndex: SaveSlotIndex, isNewVoyage: boolean): void {
        AudioSystem.playFromScene(this, 'sfx_ui_select');
        this.hideSaveSlotsModal();
        this.startVoyage(isNewVoyage, slotIndex);
    }

    public eraseSaveSlot(slotIndex: SaveSlotIndex): void {
        SaveManagerV3.deleteSlot(slotIndex);
        this.pendingEraseSlot = null;
        AudioSystem.playFromScene(this, 'sfx_ui_back');
        if (this.saveSlotsModalOpen) {
            this.showSaveSlotsModal();
        }
    }

    public hideSaveSlotsModal(): void {
        this.saveSlotsModalOpen = false;
        this.pendingEraseSlot = null;
        this.saveSlotsContainer?.destroy?.();
        this.saveSlotsContainer = undefined;
        for (const obj of this.saveSlotsModalObjects) {
            obj?.destroy?.();
        }
        this.saveSlotsModalObjects = [];
    }

    public showSaveSlotsModal(): void {
        // Rebuild cleanly so live slot updates & inline erase confirm always stay crisp
        this.saveSlotsContainer?.destroy?.();
        this.saveSlotsContainer = undefined;
        for (const obj of this.saveSlotsModalObjects) {
            obj?.destroy?.();
        }
        this.saveSlotsModalObjects = [];
        this.saveSlotsModalOpen = true;

        const width = this.cameras?.main?.width ?? 1280;
        const height = this.cameras?.main?.height ?? 720;
        const compact = isCompactPortraitViewport();
        const cx = width * 0.5;
        const cy = height * 0.5;
        const boxW = Math.min(compact ? 740 : 680, width - 48);
        const boxH = Math.min(compact ? 520 : 454, height - 64);
        const bx = Math.round(cx - boxW * 0.5);
        const by = Math.round(cy - boxH * 0.5);

        const items: any[] = [];

        const overlay = this.add.graphics?.();
        if (overlay) {
            overlay.fillStyle(0x050408, 0.84);
            overlay.fillRect(0, 0, width, height);
            overlay.setDepth?.(45);
            items.push(overlay);
        }

        const panel = this.add.graphics?.();
        if (panel) {
            panel.fillStyle(GameConfig.ui.darkGlass, 0.98);
            panel.fillRoundedRect?.(bx, by, boxW, boxH, 10);
            panel.lineStyle?.(2, GameConfig.ui.brassLight, 1);
            panel.strokeRoundedRect?.(bx, by, boxW, boxH, 10);
            panel.lineStyle?.(1, GameConfig.ui.brassDark, 0.85);
            panel.strokeRoundedRect?.(bx + 5, by + 5, boxW - 10, boxH - 10, 7);
            panel.setDepth?.(46);
            items.push(panel);
        }

        const title = this.add.text(cx, by + 30, 'VOYAGE SAVE SLOTS', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '26px' : '22px',
            color: '#f2d9a2',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth?.(47);
        items.push(title);

        const slots = SaveManagerV3.listSlots();
        const activeSlot = SaveManagerV3.getActiveSlot();
        const cardH = compact ? 114 : 98;
        const cardGap = 12;
        const cardW = boxW - 44;
        const cardX = bx + 22;

        for (let i = 0; i < slots.length; i++) {
            const slot = slots[i];
            const cardY = by + 64 + i * (cardH + cardGap);
            const isActive = slot.slotIndex === activeSlot;
            const confirmingErase = this.pendingEraseSlot === slot.slotIndex;

            const cardBg = this.add.graphics?.();
            if (cardBg) {
                cardBg.fillStyle(isActive ? 0x221c33 : 0x151120, 0.95);
                cardBg.fillRoundedRect?.(cardX, cardY, cardW, cardH, 7);
                cardBg.lineStyle?.(isActive ? 2 : 1.2, isActive ? 0x9ef0e6 : GameConfig.ui.brassDark, 0.95);
                cardBg.strokeRoundedRect?.(cardX, cardY, cardW, cardH, 7);
                cardBg.setDepth?.(47);
                items.push(cardBg);
            }

            const slotHeading = `SLOT ${slot.slotIndex + 1}${isActive ? '  ·  ACTIVE' : ''}`;
            const headTxt = this.add.text(cardX + 16, cardY + 14, slotHeading, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: compact ? '18px' : '15px',
                fontStyle: 'bold',
                color: isActive ? '#9ef0e6' : '#f2d9a2'
            }).setDepth?.(48);
            items.push(headTxt);

            const detailLine = slot.exists
                ? `${formatZoneDisplayName(slot.zoneId)}  ·  ${formatVoyagePlayTime(slot.playTimeMs)}`
                : 'EMPTY THREAD — Ready for New Voyage';
            const detailTxt = this.add.text(cardX + 16, cardY + (compact ? 42 : 38), detailLine, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: compact ? '16px' : '14px',
                color: slot.exists ? '#e2d7c5' : '#8b8299'
            }).setDepth?.(48);
            items.push(detailTxt);

            if (slot.exists) {
                const statsLine = `Relics: ${slot.relicCount}   ·   Threads: ${slot.threads}`;
                const statsTxt = this.add.text(cardX + 16, cardY + (compact ? 70 : 62), statsLine, {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: compact ? '14px' : '12px',
                    color: '#bfb5a4'
                }).setDepth?.(48);
                items.push(statsTxt);

                if (confirmingErase) {
                    const confirmEraseBtn = this.add.text(cardX + cardW - 122, cardY + cardH * 0.5, '[ CONFIRM ERASE ]', {
                        fontFamily: GameConfig.ui.fontFamily,
                        fontSize: compact ? '14px' : '13px',
                        fontStyle: 'bold',
                        color: '#ffd38a',
                        backgroundColor: '#5c2128',
                        padding: { x: 10, y: 7 }
                    }).setOrigin(1, 0.5).setDepth?.(48);
                    confirmEraseBtn.setInteractive?.({ useHandCursor: true });
                    confirmEraseBtn.on?.('pointerup', () => this.eraseSaveSlot(slot.slotIndex));
                    items.push(confirmEraseBtn);

                    const cancelEraseBtn = this.add.text(cardX + cardW - 16, cardY + cardH * 0.5, '[ CANCEL ]', {
                        fontFamily: GameConfig.ui.fontFamily,
                        fontSize: compact ? '14px' : '13px',
                        color: '#d0c8b0',
                        backgroundColor: '#231d33',
                        padding: { x: 10, y: 7 }
                    }).setOrigin(1, 0.5).setDepth?.(48);
                    cancelEraseBtn.setInteractive?.({ useHandCursor: true });
                    cancelEraseBtn.on?.('pointerup', () => {
                        this.pendingEraseSlot = null;
                        AudioSystem.playFromScene(this, 'sfx_ui_back');
                        this.showSaveSlotsModal();
                    });
                    items.push(cancelEraseBtn);
                } else {
                    const playBtn = this.add.text(cardX + cardW - 114, cardY + cardH * 0.5, '[ PLAY ]', {
                        fontFamily: GameConfig.ui.fontFamily,
                        fontSize: compact ? '16px' : '14px',
                        fontStyle: 'bold',
                        color: '#0b0a10',
                        backgroundColor: '#9ef0e6',
                        padding: { x: 14, y: 8 }
                    }).setOrigin(1, 0.5).setDepth?.(48);
                    playBtn.setInteractive?.({ useHandCursor: true });
                    playBtn.on?.('pointerup', () => this.selectSaveSlot(slot.slotIndex, false));
                    items.push(playBtn);

                    const eraseBtn = this.add.text(cardX + cardW - 16, cardY + cardH * 0.5, '[ ERASE ]', {
                        fontFamily: GameConfig.ui.fontFamily,
                        fontSize: compact ? '15px' : '13px',
                        color: '#e5989b',
                        backgroundColor: '#2b1b24',
                        padding: { x: 10, y: 8 }
                    }).setOrigin(1, 0.5).setDepth?.(48);
                    eraseBtn.setInteractive?.({ useHandCursor: true });
                    eraseBtn.on?.('pointerup', () => {
                        this.pendingEraseSlot = slot.slotIndex;
                        AudioSystem.playFromScene(this, 'sfx_ui_move');
                        this.showSaveSlotsModal();
                    });
                    items.push(eraseBtn);
                }
            } else {
                const startBtn = this.add.text(cardX + cardW - 16, cardY + cardH * 0.5, '[ START IN SLOT ]', {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: compact ? '16px' : '14px',
                    fontStyle: 'bold',
                    color: '#f2d9a2',
                    backgroundColor: '#2a223d',
                    padding: { x: 14, y: 8 }
                }).setOrigin(1, 0.5).setDepth?.(48);
                startBtn.setInteractive?.({ useHandCursor: true });
                startBtn.on?.('pointerup', () => this.selectSaveSlot(slot.slotIndex, true));
                items.push(startBtn);
            }
        }

        const closeBtn = this.add.text(cx, by + boxH - 28, '[ CLOSE (ESC) ]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: compact ? '18px' : '15px',
            color: '#e2d7c5',
            backgroundColor: '#2e2547',
            padding: { x: 18, y: 7 }
        }).setOrigin(0.5).setDepth?.(48);
        closeBtn.setInteractive?.({ useHandCursor: true });
        closeBtn.on?.('pointerup', () => {
            AudioSystem.playFromScene(this, 'sfx_ui_back');
            this.hideSaveSlotsModal();
        });
        items.push(closeBtn);

        this.saveSlotsModalObjects = items.filter(Boolean);
        if (typeof this.add.container === 'function') {
            this.saveSlotsContainer = this.add.container(0, 0, this.saveSlotsModalObjects as any[]);
            this.saveSlotsContainer.setDepth?.(45);
        }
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
            '• DODGE-ROLL (Independent Direction & i-frames): Right-Click (RMB) or Spacebar',
            '  (Desktop rolls directly toward cursor! Mobile: Fast Directional Flick on Right Screen)',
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
