import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { UI_ICON_FRAMES } from '../config/AssetManifest';
import { DialogueOverlay, DialoguePayload } from '../ui/DialogueOverlay';
import { V3TouchOverlaySnapshot } from '../core/V3InputController';
import { isCompactPortraitViewport, isTouchCapabilityDetected } from '../core/TouchInput';
import { ArrowType } from '../combat/PlayerStateMachine';
import { loadGameSettings, saveGameSettings } from '../core/GameSettings';
import { AudioSystem } from '../systems/AudioSystem';

export interface V3HudSyncPayload {
    hp: number;
    maxHp: number;
    threadEnergy: number;
    maxThreadEnergy: number;
    activeArrowType: ArrowType;
    spoolCharges: number;
    maxSpoolCharges: number;
    dashCharges: number;
    maxDashCharges: number;
    sparkyCooldown01: number;
    threads: number;
    relics: string[];
    objective: string;
    nearInteractable: boolean;
}

const ARROW_HUD_META: Record<ArrowType, { name: string; short: string; cost: number; color: number; hex: string }> = {
    white_root: { name: 'WHITE-ROOT', short: 'W-ROOT', cost: 0, color: 0x9ef0e6, hex: '#9ef0e6' },
    shock_bolt: { name: 'SHOCK-BOLT', short: 'SHOCK', cost: GameConfig.v3.bow.shockBolt.energyCost, color: 0xffd166, hex: '#ffd166' },
    vine_barb: { name: 'VINE-BARB', short: 'VINE', cost: GameConfig.v3.bow.vineBarb.energyCost, color: 0x5fe39b, hex: '#5fe39b' }
};

/**
 * V3HudScene — Minimalist Bow-First Action-Adventure HUD Overlay (Zoom 1.0)
 *
 * Strictly view-only: receives state snapshots over game.events (Events.V3_*).
 * Hides desktop action dock during Dialogue or Touch Mode and scales cleanly for portrait mobile.
 */
export class V3HudScene extends Phaser.Scene {
    private barGraphics!: Phaser.GameObjects.Graphics;
    private hpText!: Phaser.GameObjects.Text;
    private activeArrowTopText!: Phaser.GameObjects.Text;
    private relicBadgeText!: Phaser.GameObjects.Text;
    private threadsText!: Phaser.GameObjects.Text;
    private pauseBtn!: Phaser.GameObjects.Text;
    private objectiveText!: Phaser.GameObjects.Text;

    // Compact bottom-left action dock (hidden during Dialogue or Touch Mode)
    private dockGraphics!: Phaser.GameObjects.Graphics;
    private dockTexts: Phaser.GameObjects.Text[] = [];
    private sparkySlotLabel!: Phaser.GameObjects.Text;
    private arrowSlotLabels: Record<ArrowType, Phaser.GameObjects.Text> = {} as any;

    // Transient Zone Banner & Toast
    private bannerContainer!: Phaser.GameObjects.Container;
    private bannerTitle!: Phaser.GameObjects.Text;
    private bannerSub!: Phaser.GameObjects.Text;
    private bannerTimer?: Phaser.Time.TimerEvent;

    private toastText!: Phaser.GameObjects.Text;
    private toastTimer?: Phaser.Time.TimerEvent;

    // Dialogue & Pause modal
    private dialogue!: DialogueOverlay;
    private pauseContainer!: Phaser.GameObjects.Container;
    private shakeToggleText!: Phaser.GameObjects.Text;
    private isPaused = false;
    private isDialogueOpen = false;
    private isTouchActive = false;
    private isCompactMobileHud = false;

    // Mobile Touch Overlay (only visible when touch is active)
    private touchGraphics!: Phaser.GameObjects.Graphics;
    private touchButtonLabels = new Map<string, Phaser.GameObjects.Text>();

    private lastState: V3HudSyncPayload = {
        hp: GameConfig.v3.player.maxHealth,
        maxHp: GameConfig.v3.player.maxHealth,
        threadEnergy: 40,
        maxThreadEnergy: GameConfig.v3.player.maxThreadEnergy,
        activeArrowType: 'white_root',
        spoolCharges: GameConfig.v3.healSpool.maxCharges,
        maxSpoolCharges: GameConfig.v3.healSpool.maxCharges,
        dashCharges: GameConfig.v3.player.maxDashCharges,
        maxDashCharges: GameConfig.v3.player.maxDashCharges,
        sparkyCooldown01: 0,
        threads: 0,
        relics: [],
        objective: 'Explore the Hollow Courtyard → Open the Cloister Gate',
        nearInteractable: false
    };

    private eventBindings: Array<{ event: string; fn: (...args: any[]) => void }> = [];

    constructor() {
        super('V3HudScene');
    }

    public create(): void {
        this.cameras.main.setZoom(1.0);
        const w = this.cameras.main.width;
        const h = this.cameras.main.height;
        const winW = typeof window !== 'undefined' ? window.innerWidth : w;
        const winH = typeof window !== 'undefined' ? window.innerHeight : h;

        this.isDialogueOpen = false;
        this.isTouchActive = isTouchCapabilityDetected(undefined, Math.min(w, winW));
        this.isCompactMobileHud = this.isTouchActive && (winW <= 500 || isCompactPortraitViewport(winW, winH));
        const sHud = this.isCompactMobileHud ? 1.4 : 1.0;

        // ─── 1. Top-Left Vitals Cluster (Scarf HP, Thread Energy, Spools, Dash Pips) ───
        this.barGraphics = this.add.graphics().setDepth(100);

        this.hpText = this.add.text(Math.round(22 + 152 * sHud + 10), Math.round(14 + 6 * sHud), '100/100', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(12 * sHud)}px`,
            color: '#e2d7c5',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(0, 0.5).setDepth(102);

        this.activeArrowTopText = this.add.text(Math.round(22 + 124 * sHud + 10), Math.round(14 + 20 * sHud + 3.5 * sHud), 'WHITE-ROOT', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(10 * sHud)}px`,
            color: '#9ef0e6',
            stroke: '#0b0a10',
            strokeThickness: 2
        }).setOrigin(0, 0.5).setDepth(102);

        this.relicBadgeText = this.add.text(22, Math.round(14 + 60 * sHud), '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(11 * sHud)}px`,
            color: '#f2d9a2',
            backgroundColor: '#1a1524',
            padding: { x: 6, y: 2 }
        }).setDepth(102).setVisible(false);

        // ─── 2. Top-Right Threads & 1-Line Objective Whisper ───
        if (this.textures?.exists?.('ui_icons')) {
            this.add.image(w - Math.round(94 * sHud), Math.round(24 * sHud), 'ui_icons', UI_ICON_FRAMES.threads)
                .setScale(1.25 * sHud)
                .setDepth(102);
        }
        this.threadsText = this.add.text(w - Math.round(78 * sHud), Math.round(24 * sHud), '0', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(17 * sHud)}px`,
            color: '#f2d9a2',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(0, 0.5).setDepth(102);

        this.pauseBtn = this.add.text(w - 22, Math.round(24 * sHud), '[ESC]', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(12 * sHud)}px`,
            color: '#9d93a8',
            stroke: '#0b0a10',
            strokeThickness: 2
        }).setOrigin(1, 0.5).setDepth(102).setInteractive({ useHandCursor: true });
        this.pauseBtn.on('pointerup', () => {
            this.game.events.emit(Events.V3_PAUSE_TOGGLED);
        });

        this.objectiveText = this.add.text(w - 22, Math.round(24 * sHud + 22 * sHud), this.lastState.objective, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: `${Math.round(12 * sHud)}px`,
            color: '#c9bfb0',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(1, 0.5).setDepth(102);

        // ─── 3. Bottom-Left Compact Bow-First Action Dock (Desktop only) ───
        this.dockGraphics = this.add.graphics().setDepth(100);
        this.dockTexts = [];
        const dockY = h - 34;

        const addDockText = (x: number, y: number, txt: string, color: string, size = '10px') => {
            const t = this.add.text(x, y, txt, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: size,
                color
            }).setDepth(103);
            this.dockTexts.push(t);
            return t;
        };

        // LMB Draw Bow
        addDockText(28, dockY - 7, 'LMB', '#f2d9a2');
        addDockText(28, dockY + 5, 'Draw Bow', '#cfc5b4');

        // 3 Switchable Arrow Slots (1 White-Root · 2 Shock · 3 Vine via RMB / Q / 1-3)
        const arrowSlots: Array<{ type: ArrowType; key: string; label: string; x: number }> = [
            { type: 'white_root', key: '1', label: 'W-Root', x: 112 },
            { type: 'shock_bolt', key: '2', label: 'Shock 20E', x: 184 },
            { type: 'vine_barb', key: '3', label: 'Vine 15E', x: 266 }
        ];
        for (const slot of arrowSlots) {
            addDockText(slot.x + 6, dockY - 7, `[${slot.key}]`, '#f2d9a2');
            this.arrowSlotLabels[slot.type] = addDockText(slot.x + 6, dockY + 5, slot.label, '#cfc5b4');
        }
        addDockText(344, dockY - 2, 'RMB/Q', '#8f849c', '9px');

        // Dash, Spool, Sparky
        const utilitySlots = [
            { key: 'SPC', label: 'Dash', x: 392 },
            { key: 'R', label: 'Spool', x: 460 },
            { key: 'E', label: 'Sparky', x: 526 }
        ];
        for (const s of utilitySlots) {
            addDockText(s.x + 6, dockY - 7, s.key, '#f2d9a2');
            const lbl = addDockText(s.x + 6, dockY + 5, s.label, '#cfc5b4');
            if (s.key === 'E') {
                this.sparkySlotLabel = lbl;
            }
        }

        // ─── 4. Transient Zone Banner & Toast ───
        const bannerBg = this.add.graphics();
        bannerBg.fillStyle(0x0d0b14, 0.72);
        bannerBg.fillRect(w * 0.5 - 210, 82, 420, 48);
        bannerBg.lineStyle(1, GameConfig.ui.brassLight, 0.75);
        bannerBg.lineBetween(w * 0.5 - 190, 82, w * 0.5 + 190, 82);
        bannerBg.lineBetween(w * 0.5 - 190, 130, w * 0.5 + 190, 130);

        this.bannerTitle = this.add.text(w * 0.5, 98, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '20px',
            color: '#f2d9a2',
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(0.5);

        this.bannerSub = this.add.text(w * 0.5, 119, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '11px',
            color: '#c9bfb0'
        }).setOrigin(0.5);

        this.bannerContainer = this.add.container(0, 0, [bannerBg, this.bannerTitle, this.bannerSub]);
        this.bannerContainer.setDepth(220).setAlpha(0);

        this.toastText = this.add.text(w * 0.5, 60, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '14px',
            color: '#9ef0e6',
            backgroundColor: '#13101b',
            padding: { x: 12, y: 5 }
        }).setOrigin(0.5).setDepth(230).setAlpha(0);

        // ─── 5. Dialogue & Pause Modals ───
        this.dialogue = new DialogueOverlay(this);
        this.buildPauseModal(w, h);

        // ─── 6. Touch Overlay Layer ───
        this.touchGraphics = this.add.graphics().setDepth(180);

        // ─── 7. Event Listeners ───
        this.bindGameEvent(Events.V3_HUD_SYNC, (payload: V3HudSyncPayload) => {
            this.lastState = payload;
            this.redrawHud();
        });
        this.bindGameEvent(Events.V3_ZONE_BANNER, (data: { title: string; subtitle?: string }) => {
            this.showZoneBanner(data.title, data.subtitle ?? '');
        });
        this.bindGameEvent(Events.V3_TOAST, (text: string) => {
            this.showToast(text);
        });
        this.bindGameEvent(Events.V3_DIALOGUE_OPEN, (payload: DialoguePayload) => {
            this.isDialogueOpen = true;
            this.touchGraphics.clear();
            for (const lbl of this.touchButtonLabels.values()) lbl.setVisible(false);
            this.dialogue.open(payload);
            this.redrawHud();
        });
        this.bindGameEvent(Events.V3_DIALOGUE_CLOSE, () => {
            this.isDialogueOpen = false;
            this.redrawHud();
        });
        this.bindGameEvent(Events.V3_PAUSE_TOGGLED, (paused?: boolean) => {
            const next = typeof paused === 'boolean' ? paused : !this.isPaused;
            this.isPaused = next;
            this.pauseContainer.setVisible(next);
        });
        this.bindGameEvent(Events.V3_TOUCH_OVERLAY_SYNC, (snapshot: V3TouchOverlaySnapshot) => {
            const changedTouch = this.isTouchActive !== snapshot.enabled;
            this.isTouchActive = snapshot.enabled;
            if (changedTouch) {
                this.redrawHud();
            }
            this.redrawTouchOverlay(snapshot);
        });

        this.events.on('shutdown', () => this.cleanup());
        this.events.on('destroy', () => this.cleanup());

        this.redrawHud();
    }

    public update(_time: number, delta: number): void {
        this.dialogue?.update(delta);
    }

    private bindGameEvent(event: string, fn: (...args: any[]) => void): void {
        this.game.events.on(event, fn);
        this.eventBindings.push({ event, fn });
    }

    private redrawHud(): void {
        const s = this.lastState;
        const h = this.cameras.main.height;
        const sHud = this.isCompactMobileHud ? 1.4 : 1.0;
        const activeMeta = ARROW_HUD_META[s.activeArrowType] ?? ARROW_HUD_META.white_root;

        this.barGraphics.clear();

        // 1. Scarf HP Bar (152x12 desktop, 1.4x compact portrait)
        const hpX = 22;
        const hpY = 14;
        const hpW = Math.round(152 * sHud);
        const hpH = Math.round(12 * sHud);
        const hpRatio = Math.max(0, Math.min(1, s.hp / Math.max(1, s.maxHp)));

        this.barGraphics.fillStyle(0x110e18, 0.92);
        this.barGraphics.fillRect(hpX - 2, hpY - 2, hpW + 4, hpH + 4);
        const scarfColor = hpRatio <= GameConfig.ui.scarfLowThreshold
            ? GameConfig.ui.scarfLowColor
            : GameConfig.ui.scarfHealthyColor;
        this.barGraphics.fillStyle(scarfColor, 1);
        this.barGraphics.fillRect(hpX, hpY, Math.round(hpW * hpRatio), hpH);

        this.barGraphics.lineStyle(1, 0x0b0a10, 0.5);
        for (let i = 1; i < 4; i++) {
            const tx = hpX + Math.round((hpW * i) / 4);
            this.barGraphics.lineBetween(tx, hpY, tx, hpY + hpH);
        }
        this.barGraphics.lineStyle(1.5, GameConfig.ui.brassLight, 0.95);
        this.barGraphics.strokeRect(hpX - 1, hpY - 1, hpW + 2, hpH + 2);

        this.hpText.setText(`${Math.ceil(s.hp)}/${s.maxHp}`);

        // 2. Thread Energy Bar (124x7 desktop, 1.4x compact portrait)
        const enX = 22;
        const enY = Math.round(14 + 20 * sHud);
        const enW = Math.round(124 * sHud);
        const enH = Math.round(7 * sHud);
        const enRatio = Math.max(0, Math.min(1, s.threadEnergy / Math.max(1, s.maxThreadEnergy)));
        const canAffordActive = s.threadEnergy >= activeMeta.cost;

        this.barGraphics.fillStyle(0x110e18, 0.9);
        this.barGraphics.fillRect(enX - 1, enY - 1, enW + 2, enH + 2);
        this.barGraphics.fillStyle(canAffordActive ? activeMeta.color : 0x456066, 1);
        this.barGraphics.fillRect(enX, enY, Math.round(enW * enRatio), enH);
        this.barGraphics.lineStyle(1, GameConfig.ui.brassDark, 0.9);
        this.barGraphics.strokeRect(enX - 1, enY - 1, enW + 2, enH + 2);

        this.activeArrowTopText
            .setText(activeMeta.cost > 0 ? `${activeMeta.name} (${activeMeta.cost}E)` : activeMeta.name)
            .setColor(canAffordActive ? activeMeta.hex : '#8b8394');

        // 3. Mending Spool Charges (3 warm crimson-brass circles)
        const pipY = Math.round(14 + 42 * sHud);
        const pipR = Math.round(6 * sHud);
        for (let i = 0; i < s.maxSpoolCharges; i++) {
            const cx = Math.round(30 + i * 20 * sHud);
            const filled = i < s.spoolCharges;
            this.barGraphics.fillStyle(filled ? 0xc83748 : 0x1e1928, 1);
            this.barGraphics.fillCircle(cx, pipY, pipR);
            this.barGraphics.lineStyle(1.5, filled ? 0xf2d9a2 : 0x4f4759, 1);
            this.barGraphics.strokeCircle(cx, pipY, pipR);
        }

        // 4. Dash Stamina Pips (2 crisp cyan-brass diamonds)
        for (let i = 0; i < s.maxDashCharges; i++) {
            const dx = Math.round(22 + 82 * sHud + i * 18 * sHud);
            const filled = i < s.dashCharges;
            this.barGraphics.fillStyle(filled ? 0x9ef0e6 : 0x1e1928, 1);
            this.barGraphics.beginPath();
            this.barGraphics.moveTo(dx, pipY - pipR);
            this.barGraphics.lineTo(dx + pipR, pipY);
            this.barGraphics.lineTo(dx, pipY + pipR);
            this.barGraphics.lineTo(dx - pipR, pipY);
            this.barGraphics.closePath();
            this.barGraphics.fillPath();
            this.barGraphics.lineStyle(1.2, filled ? 0xf2d9a2 : 0x4f4759, 1);
            this.barGraphics.strokePath();
        }

        // 5. Relic Badge
        if (s.relics.includes('thread_siphon')) {
            this.relicBadgeText.setText('RELIC: THREAD SIPHON (+6 HP & +10E Full-Draw)').setVisible(true);
        } else {
            this.relicBadgeText.setVisible(false);
        }

        // 6. Top-Right Threads & Objective
        this.threadsText.setText(String(s.threads));
        this.objectiveText.setText(s.objective);

        // 7. Bottom-Left Compact Action Dock (strictly hidden when Dialogue is open OR Touch Mode is active)
        this.dockGraphics.clear();
        const showDesktopDock = !this.isDialogueOpen && !this.isTouchActive;
        for (const t of this.dockTexts) {
            t.setVisible(showDesktopDock);
        }
        if (!showDesktopDock) {
            return;
        }

        const dockY = h - 46;
        const drawSlotBox = (x: number, w: number, borderColor: number, activeBg: boolean, cd: number = 0) => {
            this.dockGraphics.fillStyle(activeBg ? 0x221c33 : GameConfig.ui.darkGlass, activeBg ? 0.94 : 0.84);
            this.dockGraphics.fillRoundedRect(x, dockY, w, 30, 5);
            if (cd > 0) {
                this.dockGraphics.fillStyle(0x09080f, 0.65);
                this.dockGraphics.fillRect(x + 1, dockY + 1, Math.round((w - 2) * cd), 28);
            }
            this.dockGraphics.lineStyle(activeBg ? 1.8 : 1.2, borderColor, 0.95);
            this.dockGraphics.strokeRoundedRect(x, dockY, w, 30, 5);
        };

        // LMB Draw Bow
        drawSlotBox(22, 82, activeMeta.color, false);

        // 3 Switchable Arrow Types
        const arrowBoxes: Array<{ type: ArrowType; x: number; w: number }> = [
            { type: 'white_root', x: 112, w: 66 },
            { type: 'shock_bolt', x: 184, w: 76 },
            { type: 'vine_barb', x: 266, w: 72 }
        ];
        for (const ab of arrowBoxes) {
            const meta = ARROW_HUD_META[ab.type];
            const isSelected = s.activeArrowType === ab.type;
            const affordable = s.threadEnergy >= meta.cost;
            drawSlotBox(ab.x, ab.w, isSelected ? meta.color : GameConfig.ui.brassDark, isSelected);
            const lbl = this.arrowSlotLabels[ab.type];
            if (lbl) {
                lbl.setColor(isSelected ? meta.hex : affordable ? '#cfc5b4' : '#6d6675');
            }
        }

        // Dash, Spool, Sparky
        drawSlotBox(392, 62, s.dashCharges > 0 ? 0x9ef0e6 : GameConfig.ui.brassDark, false);
        drawSlotBox(460, 60, s.spoolCharges > 0 && s.hp < s.maxHp ? 0xc83748 : GameConfig.ui.brassDark, false);
        drawSlotBox(
            526,
            68,
            s.nearInteractable || s.sparkyCooldown01 <= 0 ? 0x9ef0e6 : GameConfig.ui.brassDark,
            false,
            s.sparkyCooldown01
        );

        if (this.sparkySlotLabel) {
            this.sparkySlotLabel.setText(s.nearInteractable ? 'Use' : s.sparkyCooldown01 > 0 ? 'Rechg' : 'Sparky');
        }
    }

    private showZoneBanner(title: string, subtitle: string): void {
        this.bannerTitle.setText(title);
        this.bannerSub.setText(subtitle);
        this.tweens.killTweensOf(this.bannerContainer);
        this.bannerTimer?.remove(false);

        this.tweens.add({
            targets: this.bannerContainer,
            alpha: 1,
            duration: 320,
            ease: 'Quad.easeOut'
        });
        this.bannerTimer = this.time.delayedCall(2500, () => {
            this.tweens.add({
                targets: this.bannerContainer,
                alpha: 0,
                duration: 450,
                ease: 'Quad.easeIn'
            });
        });
    }

    private showToast(message: string): void {
        this.toastText.setText(message);
        this.tweens.killTweensOf(this.toastText);
        this.toastTimer?.remove(false);

        this.tweens.add({
            targets: this.toastText,
            alpha: 1,
            duration: 200
        });
        this.toastTimer = this.time.delayedCall(2600, () => {
            this.tweens.add({
                targets: this.toastText,
                alpha: 0,
                duration: 350
            });
        });
    }

    private buildPauseModal(w: number, h: number): void {
        const cx = Math.round(w * 0.5);
        const cy = Math.round(h * 0.5);
        const boxW = 360;
        const boxH = 290;

        const scrim = this.add.rectangle(cx, cy, w, h, 0x050408, 0.72);
        const panel = this.add.graphics();
        panel.fillStyle(GameConfig.ui.darkGlass, 0.96);
        panel.fillRoundedRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 8);
        panel.lineStyle(2, GameConfig.ui.brassLight, 1);
        panel.strokeRoundedRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 8);

        const title = this.add.text(cx, cy - 110, 'VOYAGE PAUSED', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '22px',
            color: '#f2d9a2'
        }).setOrigin(0.5);

        const makeBtn = (y: number, label: string, onClick: () => void) => {
            const btn = this.add.text(cx, y, label, {
                fontFamily: GameConfig.ui.fontFamily,
                fontSize: '15px',
                color: '#e2d7c5',
                backgroundColor: '#231d33',
                padding: { x: 18, y: 7 }
            }).setOrigin(0.5).setInteractive({ useHandCursor: true });
            btn.on('pointerover', () => btn.setColor('#9ef0e6'));
            btn.on('pointerout', () => btn.setColor('#e2d7c5'));
            btn.on('pointerup', () => {
                AudioSystem.playFromScene(this, 'sfx_ui_select');
                onClick();
            });
            return btn;
        };

        const resumeBtn = makeBtn(cy - 54, 'RESUME', () => {
            this.game.events.emit(Events.V3_PAUSE_TOGGLED, false);
        });
        const shrineBtn = makeBtn(cy - 8, 'REST AT HEART-STONE', () => {
            this.game.events.emit(Events.V3_REST_AT_SHRINE_REQUEST);
            this.game.events.emit(Events.V3_PAUSE_TOGGLED, false);
        });

        const settings = loadGameSettings(this.registry);
        this.shakeToggleText = makeBtn(cy + 38, `SCREEN SHAKE: ${settings.screenShake ? 'ON' : 'OFF'}`, () => {
            const cur = loadGameSettings(this.registry);
            const next = { ...cur, screenShake: !cur.screenShake };
            saveGameSettings(next, this.registry);
            this.game.events.emit(Events.SETTINGS_CHANGED, next);
            this.shakeToggleText.setText(`SCREEN SHAKE: ${next.screenShake ? 'ON' : 'OFF'}`);
        });

        const titleBtn = makeBtn(cy + 88, 'SAVE & RETURN TO TITLE', () => {
            this.game.events.emit(Events.V3_RETURN_TITLE);
        });

        this.pauseContainer = this.add.container(0, 0, [
            scrim,
            panel,
            title,
            resumeBtn,
            shrineBtn,
            this.shakeToggleText,
            titleBtn
        ]);
        this.pauseContainer.setDepth(2500).setVisible(false);
    }

    private redrawTouchOverlay(snapshot: V3TouchOverlaySnapshot): void {
        this.touchGraphics.clear();
        if (!snapshot.enabled || this.isDialogueOpen) {
            for (const lbl of this.touchButtonLabels.values()) lbl.setVisible(false);
            return;
        }

        // Left Move Stick
        const stick = snapshot.leftStick;
        if (stick.active) {
            this.touchGraphics.fillStyle(0x13101b, 0.38);
            this.touchGraphics.fillCircle(stick.originX, stick.originY, snapshot.stickMaxRadius);
            this.touchGraphics.lineStyle(2, GameConfig.ui.brassLight, 0.7);
            this.touchGraphics.strokeCircle(stick.originX, stick.originY, snapshot.stickMaxRadius);

            const dx = stick.currentX - stick.originX;
            const dy = stick.currentY - stick.originY;
            const len = Math.hypot(dx, dy);
            const clamped = Math.min(len, snapshot.stickMaxRadius);
            const kx = len > 0.1 ? stick.originX + (dx / len) * clamped : stick.originX;
            const ky = len > 0.1 ? stick.originY + (dy / len) * clamped : stick.originY;

            this.touchGraphics.fillStyle(0xf2d9a2, 0.78);
            this.touchGraphics.fillCircle(kx, ky, 18);
        }

        // Right Thumb Arc Buttons
        const activeMeta = ARROW_HUD_META[this.lastState.activeArrowType] ?? ARROW_HUD_META.white_root;
        const fontSize = snapshot.compactPortrait ? '17px' : '13px';
        const strokeW = snapshot.compactPortrait ? 2.5 : 2;

        for (const btn of snapshot.buttons) {
            const isArrowBtn = btn.id === 'arrow';
            const borderCol = btn.active || btn.id === 'bow' || isArrowBtn ? activeMeta.color : GameConfig.ui.brassLight;
            this.touchGraphics.fillStyle(btn.active ? 0x2e2547 : 0x13101b, btn.active ? 0.86 : 0.66);
            this.touchGraphics.fillCircle(btn.x, btn.y, btn.radius);
            this.touchGraphics.lineStyle(strokeW, borderCol, 0.92);
            this.touchGraphics.strokeCircle(btn.x, btn.y, btn.radius);

            const displayLabel = isArrowBtn ? activeMeta.short : btn.label;
            let lbl = this.touchButtonLabels.get(btn.id);
            if (!lbl) {
                lbl = this.add.text(btn.x, btn.y, displayLabel, {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize,
                    fontStyle: 'bold',
                    color: '#f2d9a2',
                    stroke: '#0b0a10',
                    strokeThickness: 3
                }).setOrigin(0.5).setDepth(182);
                this.touchButtonLabels.set(btn.id, lbl);
            }
            lbl.setText(displayLabel);
            lbl.setColor(isArrowBtn ? activeMeta.hex : '#f2d9a2');
            lbl.setFontSize(fontSize);
            lbl.setPosition(btn.x, btn.y).setVisible(true);
        }

        // Right drag-aim indicator while drawing Bow on touch
        const aimStick = snapshot.rightAimStick;
        if (aimStick.active) {
            const dx = aimStick.currentX - aimStick.originX;
            const dy = aimStick.currentY - aimStick.originY;
            const len = Math.hypot(dx, dy);
            if (len > 10) {
                const clamped = Math.min(len, 58);
                const ax = aimStick.originX + (dx / len) * clamped;
                const ay = aimStick.originY + (dy / len) * clamped;
                this.touchGraphics.lineStyle(2.5, activeMeta.color, 0.9);
                this.touchGraphics.lineBetween(aimStick.originX, aimStick.originY, ax, ay);
                this.touchGraphics.fillStyle(activeMeta.color, 0.9);
                this.touchGraphics.fillCircle(ax, ay, 8);
            }
        }
    }

    private cleanup(): void {
        for (const { event, fn } of this.eventBindings) {
            this.game?.events?.off?.(event, fn);
        }
        this.eventBindings = [];
        this.dialogue?.destroy();
        this.bannerTimer?.remove(false);
        this.toastTimer?.remove(false);
    }
}
