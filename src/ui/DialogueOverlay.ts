import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { AudioSystem } from '../systems/AudioSystem';
import { V3_HUD_CLICK_REGISTRY_KEY } from '../core/V3InputController';

export interface DialoguePayload {
    speaker: string;
    pages: string[];
}

/**
 * DialogueOverlay — Typewriter Brass Panel for Lore Terminals & Milestone Readouts
 */
export class DialogueOverlay {
    private readonly scene: Phaser.Scene;
    private readonly container: Phaser.GameObjects.Container;
    private readonly speakerText: Phaser.GameObjects.Text;
    private readonly bodyText: Phaser.GameObjects.Text;
    private readonly promptText: Phaser.GameObjects.Text;
    private readonly hitZone: Phaser.GameObjects.Rectangle;

    private active = false;
    private openedAtMs = 0;
    private pages: string[] = [];
    private pageIndex = 0;
    private charProgress = 0;
    private readonly charsPerSec = 52;

    private keyAdvanceHandler?: () => void;
    private keyEscHandler?: () => void;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        const w = scene.cameras?.main?.width ?? 1280;
        const h = scene.cameras?.main?.height ?? 720;

        const panelW = Math.min(720, w - 64);
        const panelH = 148;
        const px = Math.round((w - panelW) * 0.5);
        const py = Math.min(515, h - panelH - 56);

        const bg = scene.add.graphics();
        bg.fillStyle(GameConfig.ui.darkGlass, 0.94);
        bg.fillRoundedRect(px, py, panelW, panelH, 8);
        bg.lineStyle(2, GameConfig.ui.brassLight, 1);
        bg.strokeRoundedRect(px, py, panelW, panelH, 8);
        bg.lineStyle(1, GameConfig.ui.brassDark, 0.85);
        bg.strokeRoundedRect(px + 4, py + 4, panelW - 8, panelH - 8, 6);

        this.speakerText = scene.add.text(px + 22, py + 14, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#f2d9a2',
            fontStyle: 'bold'
        });

        this.bodyText = scene.add.text(px + 22, py + 40, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '15px',
            color: '#e2d7c5',
            wordWrap: { width: panelW - 44 },
            lineSpacing: 5
        });

        this.promptText = scene.add.text(px + panelW - 22, py + panelH - 18, '[E / TAP] NEXT', {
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

        this.container = scene.add.container(0, 0, [bg, this.speakerText, this.bodyText, this.promptText, this.hitZone]);
        this.container.setDepth(2400);
        this.container.setVisible(false);

        const kb = scene.input?.keyboard;
        if (kb && typeof kb.on === 'function') {
            this.keyAdvanceHandler = () => {
                if (this.active && this.canHandleInputNow()) this.advance();
            };
            this.keyEscHandler = () => {
                if (this.active && this.canHandleInputNow()) this.close();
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
            this.close();
        }
    }

    public close(): void {
        if (!this.active) return;
        this.active = false;
        this.container.setVisible(false);
        AudioSystem.playFromScene(this.scene, 'sfx_ui_back');
        this.scene.game?.events?.emit(Events.V3_DIALOGUE_CLOSE);
    }

    private updatePromptLabel(): void {
        const isLast = this.pageIndex >= this.pages.length - 1;
        const pageTag = `${this.pageIndex + 1}/${this.pages.length}`;
        this.promptText.setText(isLast ? `[E / TAP] CLOSE (${pageTag})` : `[E / TAP] NEXT (${pageTag})`);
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
