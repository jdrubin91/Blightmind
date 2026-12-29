import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { hasValidV3Texture, V3_ASSET_KEYS } from '../config/V3Assets';
import { V3StationMode } from '../config/V3Data';
import { AudioSystem } from '../systems/AudioSystem';
import { V3_HUD_CLICK_REGISTRY_KEY } from '../core/V3InputController';

export interface DialoguePayload {
    speaker: string;
    pages: string[];
    portraitFrame?: number;
    onCloseOpenStation?: V3StationMode;
}

/**
 * DialogueOverlay — Typewriter Brass Panel for Lore Terminals, Sanctuary NPCs & Milestone Readouts
 *
 * - Supports optional 48x48 `v3_hub_portraits` frame (0 = Archivist-Unit 04, 1 = Loom-Keeper Automaton)
 * - Full-viewport tap/click advance with 120ms open debounce & `V3_HUD_CLICK_REGISTRY_KEY` leak guard
 */
export class DialogueOverlay {
    private readonly scene: Phaser.Scene;
    private readonly container: Phaser.GameObjects.Container;
    private readonly portraitBezel: Phaser.GameObjects.Graphics;
    private readonly portraitSprite?: Phaser.GameObjects.Image;
    private readonly speakerText: Phaser.GameObjects.Text;
    private readonly bodyText: Phaser.GameObjects.Text;
    private readonly promptText: Phaser.GameObjects.Text;
    private readonly hitZone: Phaser.GameObjects.Rectangle;

    private readonly panelX: number;
    private readonly panelY: number;
    private readonly panelW: number;

    private active = false;
    private openedAtMs = 0;
    private pages: string[] = [];
    private pageIndex = 0;
    private charProgress = 0;
    private pendingStationOnClose?: V3StationMode;
    private readonly charsPerSec = 52;

    private keyAdvanceHandler?: () => void;
    private keyEscHandler?: () => void;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        const w = scene.cameras?.main?.width ?? 1280;
        const h = scene.cameras?.main?.height ?? 720;

        this.panelW = Math.min(740, w - 64);
        const panelH = 152;
        this.panelX = Math.round((w - this.panelW) * 0.5);
        this.panelY = Math.min(512, h - panelH - 54);

        const bg = scene.add.graphics();
        bg.fillStyle(GameConfig.ui.darkGlass, 0.95);
        bg.fillRoundedRect(this.panelX, this.panelY, this.panelW, panelH, 8);
        bg.lineStyle(2, GameConfig.ui.brassLight, 1);
        bg.strokeRoundedRect(this.panelX, this.panelY, this.panelW, panelH, 8);
        bg.lineStyle(1, GameConfig.ui.brassDark, 0.85);
        bg.strokeRoundedRect(this.panelX + 4, this.panelY + 4, this.panelW - 8, panelH - 8, 6);

        this.portraitBezel = scene.add.graphics();
        this.portraitBezel.fillStyle(0x0f0c18, 0.96);
        this.portraitBezel.fillRoundedRect(this.panelX + 18, this.panelY + 24, 96, 96, 6);
        this.portraitBezel.lineStyle(2, GameConfig.ui.brassLight, 0.95);
        this.portraitBezel.strokeRoundedRect(this.panelX + 18, this.panelY + 24, 96, 96, 6);
        this.portraitBezel.setVisible?.(false);

        if (typeof scene.add.image === 'function') {
            const hasPortrait = hasValidV3Texture(scene, V3_ASSET_KEYS.HUB_PORTRAITS);
            if (hasPortrait) {
                this.portraitSprite = scene.add.image(
                    this.panelX + 66,
                    this.panelY + 72,
                    V3_ASSET_KEYS.HUB_PORTRAITS,
                    0
                );
                this.portraitSprite.setScale?.(1.85);
                this.portraitSprite.setVisible?.(false);
            }
        }

        this.speakerText = scene.add.text(this.panelX + 22, this.panelY + 14, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#f2d9a2',
            fontStyle: 'bold'
        });

        this.bodyText = scene.add.text(this.panelX + 22, this.panelY + 40, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#e2d7c5',
            wordWrap: { width: this.panelW - 44 },
            lineSpacing: 5
        });

        this.promptText = scene.add.text(this.panelX + this.panelW - 22, this.panelY + panelH - 18, '[E / TAP] NEXT', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '12px',
            color: '#9ef0e6'
        }).setOrigin(1, 0.5);

        // Full-viewport tap/click hit zone so tapping anywhere advances or closes Dialogue cleanly!
        this.hitZone = scene.add.rectangle(w * 0.5, h * 0.5, w, h, 0x000000, 0)
            .setInteractive({ useHandCursor: true });
        this.hitZone.on('pointerdown', () => {
            if (this.active) {
                this.scene.registry?.set?.(V3_HUD_CLICK_REGISTRY_KEY, Date.now());
            }
        });
        this.hitZone.on('pointerup', () => {
            if (this.active && this.canHandleInputNow()) {
                this.scene.registry?.set?.(V3_HUD_CLICK_REGISTRY_KEY, Date.now());
                this.advance();
            }
        });

        const children: Phaser.GameObjects.GameObject[] = [bg, this.portraitBezel];
        if (this.portraitSprite) children.push(this.portraitSprite);
        children.push(this.speakerText, this.bodyText, this.promptText, this.hitZone);

        this.container = scene.add.container(0, 0, children);
        this.container.setDepth(2400);
        this.container.setVisible(false);

        const kb = scene.input?.keyboard;
        if (kb && typeof kb.on === 'function') {
            this.keyAdvanceHandler = () => {
                if (this.active && this.canHandleInputNow()) this.advance();
            };
            this.keyEscHandler = () => {
                if (this.active && this.canHandleInputNow()) this.close(false);
            };
            kb.on('keydown-E', this.keyAdvanceHandler);
            kb.on('keydown-SPACE', this.keyAdvanceHandler);
            kb.on('keydown-ENTER', this.keyAdvanceHandler);
            kb.on('keydown-ESC', this.keyEscHandler);
        }
    }

    private canHandleInputNow(): boolean {
        const now = this.scene.time?.now ?? Date.now();
        return now - this.openedAtMs >= 120;
    }

    public isOpen(): boolean {
        return this.active;
    }

    public open(payload: DialoguePayload): void {
        if (!payload.pages || payload.pages.length === 0) return;
        this.pages = payload.pages;
        this.pageIndex = 0;
        this.charProgress = 0;
        this.active = true;
        this.openedAtMs = this.scene.time?.now ?? Date.now();
        this.pendingStationOnClose = payload.onCloseOpenStation;

        const showPortrait =
            typeof payload.portraitFrame === 'number' &&
            Boolean(this.portraitSprite) &&
            hasValidV3Texture(this.scene, V3_ASSET_KEYS.HUB_PORTRAITS);

        this.portraitBezel.setVisible?.(showPortrait);
        if (this.portraitSprite) {
            this.portraitSprite.setVisible?.(showPortrait);
            if (showPortrait) {
                this.portraitSprite.setFrame?.(payload.portraitFrame!);
            }
        }

        const textLeft = showPortrait ? this.panelX + 132 : this.panelX + 22;
        const wrapW = showPortrait ? this.panelW - 154 : this.panelW - 44;
        this.speakerText.setPosition?.(textLeft, this.panelY + 14);
        this.bodyText.setPosition?.(textLeft, this.panelY + 40);
        this.bodyText.setWordWrapWidth?.(wrapW);

        this.speakerText.setText(payload.speaker);
        this.bodyText.setText('');
        this.updatePromptLabel();
        this.container.setVisible(true);
        AudioSystem.playFromScene(this.scene, 'sfx_ui_select');
    }

    public update(deltaMs: number): void {
        if (!this.active) return;
        const full = this.pages[this.pageIndex] ?? '';
        if (this.charProgress < full.length) {
            this.charProgress = Math.min(full.length, this.charProgress + (deltaMs / 1000) * this.charsPerSec);
            this.bodyText.setText(full.slice(0, Math.floor(this.charProgress)));
            if (this.charProgress >= full.length) {
                this.updatePromptLabel();
            }
        }
    }

    public advance(): void {
        if (!this.active) return;
        const full = this.pages[this.pageIndex] ?? '';
        if (this.charProgress < full.length) {
            this.charProgress = full.length;
            this.bodyText.setText(full);
            this.updatePromptLabel();
            AudioSystem.playFromScene(this.scene, 'sfx_ui_move');
            return;
        }

        if (this.pageIndex + 1 < this.pages.length) {
            this.pageIndex++;
            this.charProgress = 0;
            this.bodyText.setText('');
            this.updatePromptLabel();
            AudioSystem.playFromScene(this.scene, 'sfx_ui_move');
        } else {
            this.close(true);
        }
    }

    public close(triggerPendingStation: boolean = false): void {
        if (!this.active) return;
        const nextStation = triggerPendingStation ? this.pendingStationOnClose : undefined;
        this.pendingStationOnClose = undefined;
        this.active = false;
        this.container.setVisible(false);
        AudioSystem.playFromScene(this.scene, 'sfx_ui_back');
        this.scene.game?.events?.emit(Events.V3_DIALOGUE_CLOSE);
        if (nextStation) {
            this.scene.game?.events?.emit(Events.V3_OPEN_STATION, nextStation);
        }
    }

    private updatePromptLabel(): void {
        const isLast = this.pageIndex >= this.pages.length - 1;
        const pageTag = `${this.pageIndex + 1}/${this.pages.length}`;
        const endLabel = this.pendingStationOnClose
            ? `[E / TAP] OPEN ${this.pendingStationOnClose.toUpperCase()} (${pageTag})`
            : `[E / TAP] CLOSE (${pageTag})`;
        this.promptText.setText(isLast ? endLabel : `[E / TAP] NEXT (${pageTag})`);
    }

    public destroy(): void {
        const kb = this.scene.input?.keyboard;
        if (kb && typeof kb.off === 'function') {
            if (this.keyAdvanceHandler) {
                kb.off('keydown-E', this.keyAdvanceHandler);
                kb.off('keydown-SPACE', this.keyAdvanceHandler);
                kb.off('keydown-ENTER', this.keyAdvanceHandler);
            }
            if (this.keyEscHandler) {
                kb.off('keydown-ESC', this.keyEscHandler);
            }
        }
        this.container.destroy();
    }
}
